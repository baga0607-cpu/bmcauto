"""Common recovery path for physical HTTP, Shell and IPMI exchanges."""
import hashlib
import json
import math
import uuid
from contextlib import contextmanager
from dataclasses import asdict
from types import SimpleNamespace
from urllib.parse import urljoin, urldefrag

from case_events import Interrupted, PlatformError, CaseError, digest, mask
from case_transport import Connections, TYPES, CommunicationError
from redfish_route import RedfishRoute, _origin


def snapshot(result, policy, directory, private):
    data = asdict(result)
    body = data.pop('content', None)
    if body is not None:
        checksum = hashlib.sha256(body).hexdigest()
        data.update(size=len(body), sha256=checksum)
        value = body.decode('utf-8', 'replace')
        safe = mask(value, private)
        if safe != value:
            data.update(text=safe, omitted='redacted')
        elif policy == 'summary':
            data['omitted'] = 'summary'
        elif policy == 'attachment' or len(body) > 262144 or value.encode() != body:
            if directory is None:
                data['omitted'] = 'attachment storage unavailable'
            else:
                directory.mkdir(parents=True, exist_ok=True)
                name = uuid.uuid4().hex
                with (directory / name).open('xb') as file:
                    file.write(body)
                data['attachment'] = name
        else:
            data['text'] = safe
    clean = mask(data, private)
    for key, value in data.items():
        if key in ('headers', 'stdout', 'stderr', 'uri') and value != clean[key]:
            clean['omitted'] = 'redacted'
    return clean


def restore(kind, saved, directory):
    fields = dict(saved)
    if fields.get('omitted'):
        raise Interrupted('Saved response is incomplete for replay: ' + fields['omitted'])
    if 'size' in fields:
        if 'attachment' in fields:
            name = fields.pop('attachment')
            if directory is None or uuid.UUID(hex=name).hex != name or not (directory / name).is_file():
                raise Interrupted('Required attachment unavailable')
            body = (directory / name).read_bytes()
        else:
            body = fields.pop('text').encode()
        if len(body) != fields.pop('size') or hashlib.sha256(body).hexdigest() != fields.pop('sha256'):
            raise PlatformError('Damaged saved response')
        fields['content'] = body
    if fields['error'] is not None:
        fields['error'] = CommunicationError(**fields['error'])
    return TYPES[kind](**fields)


class Tools:
    def __init__(self, ctx, module, env, stack, client):
        self.ctx, self.module, self.env = ctx, module, env
        self.sdk = client
        self.routes = module.TEST_CASE.get('command_routes', {})
        self.connections = Connections(env, stack)
        self.io = ctx.journal
        self.directory = env.get('_attachments')
        self.busy = self.verifying = False
        self.position = 0
        self.scope = env.get('_case_scope') or (self.io.peek() or {}).get('generated', {}).get('scope') or uuid.uuid4().hex

    def resources(self):
        from execution_batch import resources
        try:
            return digest([self.scope, list(resources(self.env))])
        except ValueError as exc:
            self.io.abort(Interrupted('Invalid Task connection settings.'))

    def route(self, name):
        try:
            return RedfishRoute(self.env, self.routes[name])
        except (KeyError, ValueError) as exc:
            self.io.abort(Interrupted(f'{name}: route setup failed ({exc})'))

    def for_step(self, step):
        return Redfish(self, step), Process(self, step, 'ipmi'), Process(self, step, 'shell')

    def check(self, step, timeout):
        step.running()
        self.io.require('outcome' not in step.state, 'Command after Outcome')
        self.io.require(type(timeout) in (int, float) and math.isfinite(timeout) and timeout > 0,
                        'A positive finite timeout is required')

    def perform(self, step, kind, command_id, target, details, send, *, storage='content'):
        from case_steps import valid_id
        self.io.require(not self.busy or self.verifying, 'Nested command')
        self.io.require(not self.verifying or kind != 'http' or details['method'] in ('get', 'head'),
                        'Verification must be read-only')
        self.io.require(storage in ('content', 'attachment', 'summary'), 'Invalid evidence storage')
        self.io.require(target == '' or valid_id(target, self.io.private), 'Invalid command target')
        if command_id is None:
            self.io.require(kind == 'http' and details['method'] in ('get', 'head')
                            and '/Actions/' not in details['uri'], 'Command declaration required')
            spec = dict(recovery='read_only')
        else:
            spec = step.declaration.get('commands', {}).get(command_id)
            self.io.require(spec is not None, 'Unknown command')
        policy = spec['recovery']
        if 'cleanup' in spec and getattr(step, 'restoring', False):
            self.io.require(step.cleanup_key == spec['cleanup'], 'Wrong Cleanup target')
        elif 'cleanup' in spec:
            item = self.ctx.cleanups.get(spec['cleanup'])
            self.io.require(item and item['state'] == 'Pending', 'Register Cleanup before changing the environment')
        if kind == 'http' and details['method'] not in ('get', 'head'):
            self.io.require(policy != 'read_only', 'Write cannot use read_only')
        self.io.require(not self.verifying or policy == 'read_only', 'Verification must be read-only')
        self.position += 1
        command = dict(key=f'{step.number}/{self.position}', step=step.number, tool=kind,
                       command_id=command_id, route=step.declaration.get('route'), target=target,
                       policy=policy, request=mask(details, self.io.private), storage=storage,
                       fingerprint=digest(details))
        outer = self.busy
        self.busy = True
        try:
            return self._exchange(step, spec, command, send)
        except (CaseError, PlatformError, Interrupted) as exc:
            self.io.abort(exc)
        except Exception as exc:
            self.io.abort(PlatformError(f'{kind} tool failure ({type(exc).__name__})'))
        finally:
            self.busy = outer

    def http(self, name, route, args):
        if self.sdk is None or args['auth'] != 'managed':
            return self.connections.http(name, route, **args)
        # Injected SDK transport, constrained to one call and a declared origin.
        from case_recovery import single_delivery
        from case_transport import HTTP, failure
        import requests
        method = args['method']
        options = dict(headers=args['headers'], timeout=args['timeout'])
        if args['body'] is not None:
            options['body'] = args['body']
        try:
            with single_delivery(self.sdk, method):
                response = getattr(self.sdk, method)(args['uri'], **options)
        except (OSError, requests.RequestException) as exc:
            return HTTP(uri=args['uri'], evidence_ids=[], error=failure(exc, 'request'))
        content = getattr(response, 'content', None)
        if isinstance(content, str):
            content = content.encode()
        if content is None and isinstance(getattr(response, 'text', None), str):
            content = response.text.encode()
        headers = getattr(response, 'headers', {})
        return HTTP(status_code=response.status, uri=args['uri'], content=content,
                    complete=content is not None, evidence_ids=[],
                    headers=[list(pair) for pair in (headers.items() if isinstance(headers, dict) else headers)])

    def _remember(self, result, event):
        self.ctx.evidence[result.evidence_ids[-1]] = event
        return result

    def _exchange(self, step, spec, cmd, send):
        policy, kind = cmd['policy'], cmd['tool']
        self.io.accept('command', dict(cmd, stage='prepared'))
        prior = None
        if policy == 'verify_required' and spec.get('verify_uri'):
            self.verifying = True
            try:
                prior = self._proof(step, spec)
            finally:
                self.verifying = False
        attempt = 0
        while True:
            attempt += 1
            base = dict(cmd, attempt=attempt)
            replay = self.io.peek() is not None
            self.io.accept('command', dict(base, stage='dispatching'))
            row = self.io.peek()
            if row and row['type'] == 'command' and row['data'].get('stage') in ('received', 'uncertain'):
                stage = row['data']['stage']
                event = self.io.accept('command', dict(base, stage=stage))
                saved = event['generated']
                if stage == 'received':
                    return self._remember(restore(kind, saved, self.directory), event)
                self.ctx.evidence[saved['evidence_ids'][-1]] = event
            elif not replay:
                result = send()
                result.evidence_ids = [f'{self.scope}/EV{len(self.ctx.evidence)+1:04d}']
                incomplete = result.error and result.error.send_state != 'not_sent'
                uncertain = policy != 'read_only' and (incomplete or spec.get('track_completion'))
                stage = 'uncertain' if uncertain else 'received'
                saved = snapshot(result, cmd['storage'], self.directory, self.io.private)
                event = self.io.accept('command', dict(base, stage=stage), generated=saved)
                self._remember(result, event)
                if not uncertain:
                    return result
                raise Interrupted('Command outcome unknown. Verify before retry.')
            if policy in ('read_only', 'repeatable'):
                if policy == 'repeatable' and attempt >= spec.get('max_attempts', 2):
                    raise Interrupted('Repeat limit reached')
                continue
            if policy == 'manual_required':
                raise Interrupted('Manual verification required. Command not resent.')
            while True:
                old = self.io.peek() is not None
                self.verifying = True
                try:
                    proof = self._verify(step, spec, base, prior)
                finally:
                    self.verifying = False
                self.io.accept('verification', dict(key=cmd['key'], verification=proof))
                status = proof['outcome']
                if status in ('completed', 'failed'):
                    result = TYPES[kind](verification=proof, evidence_ids=proof.get('evidence_ids', []))
                    self.io.accept('command', dict(base, stage='verified'), generated=asdict(result))
                    return result
                if status == 'not_executed' and attempt < spec.get('max_attempts', 2):
                    break
                if not old or self.io.position > self.io.saved:
                    raise Interrupted(f'{status}: command not resent')

    def _proof(self, step, spec):
        result = step.redfish.get(spec['verify_uri'])
        data = {}
        if result.complete and result.content:
            try:
                data = result.json()
            except (ValueError, UnicodeError):
                pass
        return dict(status=result.status_code, body=data if isinstance(data, dict) else {},
                    evidence_ids=result.evidence_ids)

    def _verify(self, step, spec, cmd, prior):
        method = spec['verify']
        if method.startswith('case.'):
            try:
                value = getattr(self.module, method[5:])(self.ctx, SimpleNamespace(**cmd))
            except Exception as exc:
                raise CaseError(f'Verification failed: {type(exc).__name__}') from exc
            from case_recovery import OUTCOMES
            self.io.require(isinstance(value, dict) and value.get('outcome') in OUTCOMES,
                            'Invalid verification outcome')
            self.io.require(all(k in self.ctx.evidence for k in value.get('evidence_ids', [])),
                            'Unknown verification evidence')
            return value
        now = self._proof(step, spec)
        doc, status = now['body'], 'unknown'
        field = spec.get('property', 'LastResetTime')
        if now['status'] == 200:
            if method == 'platform.property_value' and field in doc and 'expected' in spec and doc[field] == spec['expected']:
                status = 'completed'
            elif method in ('platform.bmc_reset', 'platform.host_power_cycle'):
                if prior['status'] == 200 and prior['body'].get(field) and doc.get(field) and doc[field] != prior['body'][field]:
                    status = 'completed'
            elif prior['status'] == 404 and doc.get('@odata.id') == spec['verify_uri']:
                if method == 'platform.resource_exists':
                    status = 'completed'
                elif doc.get('TaskState') == 'Completed' and doc.get('TaskStatus') == 'OK':
                    status = 'completed'
                elif doc.get('TaskState') in ('Exception', 'Cancelled', 'Killed'):
                    status = 'failed'
                elif doc.get('TaskState') in ('New', 'Running', 'Pending', 'Starting'):
                    status = 'in_progress'
        return dict(outcome=status, evidence=now, evidence_ids=now['evidence_ids'])


class Redfish:
    def __init__(self, tools, step):
        self.tools, self.step = tools, step

    def request(self, method, uri, *, command_id=None, target_id='', timeout=15, auth='managed',
                headers=None, body=None, redirects=None, max_redirects=5, inspect_hop=None,
                allow_target=None, storage='content', redirect_statuses=(301,302,307,308)):
        tools = self.tools
        tools.check(self.step, timeout)
        require = tools.io.require
        require(method in ('get','head','post','put','patch','delete'), 'Unknown HTTP method')
        require(auth in ('managed','none','explicit'), 'Invalid auth mode')
        require(redirects is None or (redirects == 'same_origin' and method in ('get','head')
                                      and type(max_redirects) is int and max_redirects >= 0), 'Invalid redirect settings')
        name = self.step.declaration.get('route')
        route = tools.route(name)
        headers = dict(headers or {})
        if auth == 'none':
            headers = {k:v for k,v in headers.items() if k.lower() not in (
                'authorization','cookie','x-auth-token','proxy-authorization')}
        current = urljoin(route.host, uri)
        visited, evidence = set(), []
        while True:
            tools.check(self.step, timeout)
            require(_origin(current) == route.origin or (auth == 'none' and not visited), 'Cross-origin request')
            require(current not in visited and len(visited) <= max_redirects, 'Invalid redirect chain')
            require(not allow_target or allow_target(current), 'Disallowed redirect target')
            visited.add(current)
            args = dict(method=method, uri=current, auth=auth, headers=headers, timeout=timeout, body=body)
            result = tools.perform(self.step, 'http', command_id, target_id, args,
                                   lambda: tools.http(name, route, args), storage=storage)
            evidence.extend(result.evidence_ids)
            if inspect_hop:
                inspect_hop(result)
            if not redirects or result.error or result.status_code not in redirect_statuses:
                result.evidence_ids = evidence
                return result
            locations = result.values('Location')
            try:
                if len(locations) != 1 or not locations[0]:
                    raise ValueError('Expected one Location')
                current = urldefrag(urljoin(current, locations[0]))[0]
                if (_origin(current) != route.origin or current in visited or len(visited) > max_redirects
                        or (allow_target and not allow_target(current))):
                    raise ValueError('Redirect limit, loop or disallowed target')
            except ValueError:
                result.error = CommunicationError('blocked', 'redirect', 'Cannot follow this redirect', 'not_sent')
                result.evidence_ids = evidence
                return result

    def get(self, uri, **options):
        return self.request('get', uri, **options)

    def head(self, uri, **options):
        return self.request('head', uri, **options)

    def post(self, uri, **options):
        return self.request('post', uri, **options)

    def patch(self, uri, **options):
        return self.request('patch', uri, **options)

    def put(self, uri, **options):
        return self.request('put', uri, **options)

    def delete(self, uri, **options):
        return self.request('delete', uri, **options)

    @contextmanager
    def traversal(self, **options):
        cache = {}
        def get(uri):
            if uri not in cache:
                cache[uri] = self.get(uri, redirects='same_origin', **options)
            return cache[uri]
        yield get


class Process:
    def __init__(self, tools, step, kind):
        self.tools, self.step, self.kind = tools, step, kind

    def run(self, command, *, command_id, timeout=15, target_id=''):
        tools = self.tools
        tools.check(self.step, timeout)
        name = self.step.declaration.get('route')
        spec = tools.routes.get(name, {})
        shell = self.kind == 'shell'
        methods = ('console','dut_console','ssh','dut_os') if shell else ('ipmi','ipmi_lan','kcs')
        tools.io.require(spec.get('method') in methods, 'Invalid tool route')
        tools.io.require(isinstance(command, str) and command.strip() if shell else
                         isinstance(command, list) and command and all(isinstance(c,str) for c in command),
                         'Invalid command')
        return tools.perform(self.step, self.kind, command_id, target_id,
                             dict(command=command, timeout=timeout),
                             lambda: tools.connections.process(self.kind, name, spec, command, timeout))

    def raw(self, netfn, command, data=(), **options):
        return self.run(['raw', *[f'0x{v:02x}' for v in (netfn, command, *data)]], **options)
