"""Durable operations for single-file run(ctx) Cases.

A Case re-enters run() after a crash. Rebuild Python locals by replaying acknowledged
responses and final observations, never by replaying an ambiguous write.
"""
import ast
import json
from contextlib import ExitStack, contextmanager
from copy import deepcopy
from types import SimpleNamespace
from urllib.parse import urljoin

import requests
from redfish_route import RedfishRoute, _origin

from case_log import ReportedCase
from result_policy import declared_method_items
from plan_state import StateError


from case_events import Interrupted, mask


@contextmanager
def single_delivery(client, method):
    """A Redfish SDK call can retry internally on timeout, even for POST."""
    transport = getattr(getattr(client, '_c', client), '_session', None)
    if transport is None:
        yield
        return
    original = transport.request
    sent = False

    def once(*args, **kwargs):
        nonlocal sent
        if sent:
            raise Interrupted('Transport retry suppressed.')
        sent = True
        kwargs['allow_redirects'] = False
        return original(*args, **kwargs)

    # This client belongs solely to the current sequential worker process.
    transport.request = once
    try:
        yield
    finally:
        transport.request = original


POLICIES = ('read_only', 'repeatable', 'verify_required', 'manual_required')
CHECKS = ('bmc_reset', 'host_power_cycle', 'firmware_update', 'redfish_task',
          'property_value', 'resource_exists')
OUTCOMES = ('completed','in_progress','not_executed','failed','unknown')


SCHEMA_VERSION = 1


def explicit(meta, tree=None):
    """Temporary v0.62 boundary until P5 replaces the installed Case files."""
    if any(isinstance(cp, dict) and 'target_required' in cp
           for step in meta.get('test_method', []) if isinstance(step, dict)
           if isinstance(step.get('checkpoints', {}), dict)
           for cp in step.get('checkpoints', {}).values()):
        return True
    if tree is not None:
        return any(isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and not n.args and n.func.attr == 'start'
                   or isinstance(n, ast.Attribute) and n.attr in
                   ('outcome', 'not_executed_remaining', 'skip_remaining', 'observe')
                   for n in ast.walk(tree))
    return False


def validate(meta, tree):
    functions = [n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
    if any(n.name == 'execute' for n in functions):
        raise StateError('Remove execute(). The only supported entry point is run(ctx).')
    if type(meta.get('schema_version')) is not int or meta['schema_version'] != SCHEMA_VERSION:
        raise StateError('TEST_CASE.schema_version must be 1.')
    runners = [n for n in functions if n.name == 'run']
    if len(runners) != 1 or not isinstance(runners[0], ast.FunctionDef):
        raise StateError('Define one synchronous run(ctx) function.')
    args = runners[0].args
    if ([arg.arg for arg in args.posonlyargs + args.args] != ['ctx'] or args.defaults
            or args.kwonlyargs or args.vararg or args.kwarg):
        raise StateError('Expected run(ctx) without additional arguments.')
    functions = {n.name for n in functions if isinstance(n, ast.FunctionDef)}
    methods = meta.get('test_method')
    if not isinstance(methods, list) or not methods:
        raise StateError('Declare a nonempty test_method list.')
    routes = meta.get('command_routes', {})
    if not isinstance(routes, dict):
        raise StateError('Declare command_routes as a dictionary.')
    strict = explicit(meta, tree)
    issues = []
    keys = set()
    for index, step in enumerate(methods, 1):
        if (not isinstance(step, dict) or type(step.get('step_number')) is not int
                or step['step_number'] != index or not isinstance(step.get('step'), str)
                or not step['step'].strip()):
            issues.append(f'Step {index}: Declare numbered steps in execution order.')
            if not isinstance(step, dict):
                continue
        if 'type' in step or 'records' in step:
            issues.append(f'Step {index}: Omit Step type and records. Report observations with step.record().')
        if 'route' in step and (not isinstance(step['route'], str) or step['route'] not in routes
                                or not isinstance(routes[step['route']], dict)):
            issues.append(f'Step {index}: Unknown command route.')
        checks = step.get('checkpoints', {})
        if not isinstance(checks, dict):
            issues.append(f'Step {index}: Checkpoints require a dictionary.')
            checks = {}
        for key, cp in checks.items():
            if not isinstance(cp, dict):
                issues.append(f'Step {index} {key}: invalid declaration')
                continue
            if not isinstance(cp.get('expected'), str) or not cp['expected'].strip():
                issues.append(f'Step {index} {key}: Checkpoints require a nonempty expected description.')
            if not isinstance(key, str) or not key.strip() or key in keys:
                issues.append(f'Step {index}: invalid or duplicate Checkpoint {key}')
            keys.add(key)
            if strict and type(cp.get('target_required')) is not bool:
                issues.append(f'Step {index} {key}: target_required must be boolean')
        if 'commands' not in step:
            continue
        if not isinstance(step['commands'], dict):
            issues.append(f'Step {index}: Use a commands dictionary with run(ctx).')
            continue
        for key, spec in step['commands'].items():
            if isinstance(spec, dict) and 'description' in spec:
                issues.append(f'Step {index}: Describe the operation in step, not in commands.')
            if not isinstance(key, str) or not key.strip() or not isinstance(spec, dict) or spec.get('recovery') not in POLICIES:
                issues.append(f'Step {index} {key}: Invalid command recovery policy.')
                continue
            if 'cleanup' in spec and (not strict or not isinstance(spec['cleanup'], str)
                    or not spec['cleanup'].strip() or spec['recovery'] == 'read_only'):
                issues.append(f'Step {index} {key}: Invalid cleanup key for write.')
            if 'max_attempts' in spec and (type(spec['max_attempts']) is not int or spec['max_attempts'] < 1):
                issues.append(f'Step {index} {key}: Expected a positive max_attempts.')
            if spec['recovery']=='verify_required':
                name = spec.get('verify','')
                if not isinstance(name, str) or name not in ({'platform.'+k for k in CHECKS} | {'case.'+k for k in functions}):
                    issues.append(f'Step {index} {key}: Unknown command verification method.')
                elif strict and name.startswith('platform.') and not spec.get('verify_uri'):
                    issues.append(f'Step {index} {key}: Missing verify_uri.')

    if issues:
        raise StateError('\n'.join(issues))
    try:
        list(declared_method_items(methods))
    except (KeyError, AttributeError, TypeError, ValueError) as error:
        raise StateError('Invalid or duplicate checkpoint declaration.') from error


class Verification:
    def __getattr__(self,key):
        if key not in OUTCOMES:
            raise AttributeError(key)
        return lambda **kwargs: dict(outcome=key,**kwargs)


def proof(client, spec, before=None):
    """Only use explicit read-only evidence. Never infer non-execution from a timeout."""
    uri = spec.get('verify_uri')
    if not uri:
        return {}
    response = client.get(uri)
    doc = response.dict or {}
    field = spec.get('property','LastResetTime')
    return dict(status=response.status, value=doc.get(field), state=doc.get('TaskState'),
                identity=doc.get('@odata.id'), job_status=doc.get('TaskStatus'))


def verify(ctx, spec, command):
    method = spec.get('verify','')
    if method.startswith('case.'):
        return getattr(ctx.module,method[5:])(ctx, SimpleNamespace(**command))
    prior = command.get('before',{})
    current = proof(ctx.client, spec)
    result = 'unknown'
    if current.get('status')==200:
        if method in ('platform.redfish_task','platform.firmware_update'):
            if current['identity']==spec['verify_uri'] and prior.get('status')==404:
                if current['state']=='Completed' and current['job_status']=='OK':
                    result='completed'
                elif current['state'] in ('Exception','Cancelled','Killed'):
                    result='failed'
                elif current['state'] in ('New','Running','Pending','Starting'):
                    result='in_progress'
        elif method in ('platform.bmc_reset','platform.host_power_cycle'):
            if prior.get('status')==200 and prior.get('value') and current.get('value') and current['value']!=prior['value']:
                result='completed'
        elif method=='platform.property_value' and 'expected' in spec and current.get('value')==spec['expected']:
            result='completed'
        elif method=='platform.resource_exists' and prior.get('status')==404 and current['identity']==spec['verify_uri']:
            result='completed'
    return dict(outcome=result, evidence=current)


class Step:
    def __init__(self, ctx, method):
        self.ctx, self.method = ctx, method
        self.number = method['step_number']
        self.redfish = self
        self.used = set()
        self.observations = []
        self.route = ctx.route(method['route']) if method.get('route') and (
            ctx.definition['command_routes'][method['route']].get('method') == 'redfish') else None

    def done(self, key):
        return key in self.ctx.finished

    def checkpoint(self, key, judgement, *, final=True, **detail):
        if not self.ctx.named and key in self.ctx.restored:
            return
        result = dict(judgement=judgement, **detail)
        self.ctx.report.checkpoint(key, **result)
        self.ctx.write(dict(type='checkpoint',key=key,step=self.number,final=final,result=result))
        if final:
            self.ctx.finished.add(key)

    def operation_result(self, **detail):
        self.ctx.report.operation_result(**detail)
        self.ctx.write(dict(type='operation_result', step=self.number, detail=detail))

    def record(self, actual):
        self.observations.append(actual)
        self.ctx.write(dict(type='record',step=self.number,actual=actual))

    def targets(self, key, discovered):
        """Yield stable target IDs from the first complete enumeration."""
        ctx = self.ctx
        group = [self.number,key]
        known = {e['target']:e['expected'] for e in ctx.history
                 if e['type']=='target' and e['group']==group}
        frozen = any(e['type']=='enumerated' and e['group']==group for e in ctx.history)
        seen = set()
        for target, expected in discovered:
            if not isinstance(target,str) or not target or target in seen:
                raise ValueError('Duplicate or invalid target ID')
            seen.add(target)
            if target in known and known[target] != expected:
                raise Interrupted('Checkpoint expectation changed for ' + target)
            if target not in known and not frozen:
                ctx.write(dict(type='target',group=group,target=target,expected=expected))
                known[target] = expected
        if not frozen:
            ctx.write(dict(type='enumerated',group=group))
        if seen != set(known):
            print('Target change:', sorted(seen.symmetric_difference(known)))
        for target, expected in known.items():
            identity = json.dumps([self.number,key,target], separators=(',',':'))
            self.method.setdefault('checkpoints',{})[identity]={'expected':expected}
        ctx.report.items = dict(declared_method_items(ctx.methods))
        ctx.report.log.declare_methods(ctx.methods)
        for target in known:
            identity = json.dumps([self.number,key,target], separators=(',',':'))
            yield identity, target, target in seen

    def traversal(self, **options):
        if not self.route:
            raise ValueError('Declare a Redfish route for traversal.')
        return self.route.traversal(**options)

    def get(self, uri, **options):
        if self.route and not options.get('command_id'):
            return self._read(uri, **options)
        return self.request('get', uri, **options)

    def _read(self, uri, *, headers=None, auth=None, timeout=15, redirects=None, refresh=False):
        target = urljoin(self.route.host, uri)
        if '/Actions/' in target:
            raise Interrupted('Declare the recovery policy for this action.')
        if auth not in (None, "none") or redirects not in (None, "same_origin"):
            raise ValueError("Unsupported Redfish request options")
        if _origin(target) != self.route.origin and auth != "none":
            raise ValueError("Authenticated GET must stay on the declared origin")
        if redirects == "same_origin":
            if auth or headers or timeout != 15:
                raise ValueError("Unsupported request options for same-origin traversal")
            with self.traversal(redirect_statuses=(301, 302, 307, 308), max_redirects=5,
                                allow_target=lambda uri: True, inspect_hop=lambda hop: None) as get:
                hop = get(target)
                return SimpleNamespace(status_code=hop.status, text=hop.text, uri=hop.uri)
        session = self.ctx.session(self.route, auth)
        response = self.ctx.read(session, target, headers=headers, verify=True if auth == "none" else self.route._verify,
                               timeout=timeout, allow_redirects=False)
        archive = headers and headers.get('Accept') == '*/*' and response.status_code < 400 and (
            response.content.startswith(b'PK') or 'zip' in response.headers.get('Content-Type',''))
        body = f"[Archive: {len(response.content)} bytes]" if archive else response.text
        self.ctx.report.log.http("GET", target, response.status_code, response.headers, body,
                                 request_headers=headers)
        return response

    def post(self, uri, **kwargs):
        return self.request('post', uri, **kwargs)

    def patch(self, uri, **kwargs):
        return self.request('patch', uri, **kwargs)

    def delete(self, uri, **kwargs):
        return self.request('delete', uri, **kwargs)

    def request(self, method, uri, *, command_id=None, target_id='', refresh=False, **kwargs):
        ctx = self.ctx
        if ctx.client is None:
            raise Interrupted('This step has no Redfish route.')
        if method not in ('get','head','post','put','patch','delete'):
            raise ValueError('Unsupported Redfish command')
        spec = self.method.get('commands',{}).get(command_id)
        if spec is None:
            if command_id or method not in ('get','head') or not uri.startswith('/redfish/') or '/Actions/' in uri:
                raise Interrupted('Declare the command and its recovery policy before execution.')
            spec = dict(recovery='read_only')
        policy = spec['recovery']
        if policy=='read_only' and method not in ('get','head'):
            raise ValueError('A write cannot use read_only recovery.')
        from case_events import digest
        key = digest([self.number,command_id or [method,uri],target_id])
        if key in self.used:
            raise Interrupted('Repeated command identity. Supply a stable target_id.')
        self.used.add(key)
        command = dict(type='command',key=key,policy=policy,method=method,uri=uri,
                       fingerprint=digest([uri,method,kwargs]))
        previous = ctx.commands.get(key)
        if previous:
            if previous.get('fingerprint') != command['fingerprint']:
                raise Interrupted('Recovery target changed.')
            if previous['stage']=='received' and not (refresh and method=='get' and policy=='read_only'):
                return SimpleNamespace(**previous['response'])
            if previous['stage']=='dispatching' and policy in ('verify_required','manual_required'):
                try:
                    check = verify(ctx,spec,previous) if policy=='verify_required' else dict(outcome='unknown')
                    outcome = check['outcome']
                except Exception:
                    check, outcome = dict(outcome='unknown'), 'unknown'
                ctx.write(dict(type='verification',key=key,verification=check))
                if outcome in ('completed','failed'):
                    # No fabricated HTTP status. The Case must evaluate actual verification evidence.
                    result = dict(status=None,status_code=None,dict={},verification=check)
                    ctx.write(dict(command,stage='received',response=result))
                    return SimpleNamespace(**result)
                if outcome!='not_executed':
                    raise Interrupted(f'{command_id}: {outcome}. Verify the DUT and retry. Command not resent.')
        if policy=='verify_required':
            command['before']=proof(ctx.client,spec)
        ctx.write(dict(command,stage='prepared'))
        ctx.write(dict(command,stage='dispatching'))
        try:
            with single_delivery(ctx.client, method):
                response = getattr(ctx.client,method)(uri,**kwargs)
            status = response.status
            result = dict(status=status, status_code=status, dict=response.dict,verification=None)
            ctx.write(dict(command,stage='received',response=result))
        except Interrupted:
            raise
        except Exception as error:
            raise Interrupted(f'{command_id or method}: command outcome unknown. Verify before retry.') from error
        return SimpleNamespace(**result)


class Context:
    def __init__(self,module,client,context,history,write,stack):
        self.module, self.client, self.context = module,client,context
        self.definition = deepcopy(module.TEST_CASE)
        self.methods = self.definition['test_method']
        self.parameters = dict(context.get('case_settings') or {})
        self.stack = stack
        self.sessions = {}
        self.routes = {}
        self.blocked = ''
        self.verification=Verification()
        # An interrupted, unfinished observation group is retried as a unit.
        partial = {}
        discarded = set()
        for i, event in enumerate(history):
            if event['type'] == 'checkpoint':
                if event['final']:
                    partial.pop(event['key'], None)
                else:
                    partial.setdefault(event['key'], []).append(i)
            elif event['type'] == 'interruption':
                for indexes in partial.values():
                    discarded.update(indexes)
                partial.clear()
        self.history = [event for i, event in enumerate(history) if i not in discarded]
        # Installed RF-01 files use with/operation_result until their scheduled P5 migration.
        # Check the whole event prefix, never treat a prior observation as a closed group.
        self.named = any(r.get('method') == 'redfish' for r in self.definition.get('command_routes', {}).values())
        self.prefix = iter([{k:v for k,v in row.items() if k!='time'} for row in history
                            if row['type'] not in ('interruption','recovery','log_path','input_required','input_resolved')])
        self.pending = next(self.prefix, None) if self.named else None
        def accept(event):
            clean = mask(event, self.private)
            if self.pending is not None:
                if self.pending != clean:
                    raise Interrupted('Saved RF-01 events diverged. Inspect the frozen Case.')
                self.pending = next(self.prefix, None)
            else:
                write(clean)
        self.write = accept
        from case_events import secrets
        self.private = secrets(context.get('redfish', {}))
        self.counter = 0
        self.commands={e['key']:e for e in history if e['type']=='command'}
        self.finished={e['key'] for e in history if e['type']=='checkpoint' and e['final']}
        if self.named:
            self.finished.clear()
        self.restored = self.finished.copy()
        self.report = ReportedCase(context, self.definition, getattr(module, 'CaseFailure', AssertionError))
        for event in history:
            if event['type']=='target':
                number,key=event['group']
                identity=json.dumps([number,key,event['target']],separators=(',',':'))
                self.methods[number-1].setdefault('checkpoints',{})[identity]={'expected':event['expected']}
        self.report.items=dict(declared_method_items(self.methods))
        self.report.log.declare_methods(self.methods)

    def read(self, session, uri, **options):
        from case_commands import snapshot, restore
        from case_transport import HTTP
        from case_events import digest, secrets
        self.counter += 1
        key = str(self.counter)
        command = dict(type='command', policy='read_only', key=key, uri=uri,
                       fingerprint=digest(options))
        self.write(dict(command, stage='dispatching'))
        directory = self.context.get('_attachments')
        if self.pending:
            response = self.pending.get('response')
            if not response:
                raise Interrupted('Missing saved response')
            self.write(dict(command, stage='received', response=response))
            if response.get('timeout'):
                raise requests.Timeout('Saved timeout')
            saved = restore('http', response, directory)
            headers = dict(saved.headers)
            raw = SimpleNamespace(getlist=saved.values)
            return SimpleNamespace(status_code=saved.status_code, headers=headers,
                                   text=saved.text, content=saved.content, raw=SimpleNamespace(headers=raw))
        try:
            response = session.get(uri, **options)
        except requests.RequestException:
            self.write(dict(command, stage='received', response={'timeout':True}))
            raise
        raw = getattr(getattr(response, 'raw', None), 'headers', None)
        fields = [[k,v] for k, value in response.headers.items()
                  for v in (raw.getlist(k) if hasattr(raw, 'getlist') else [value])]
        data = HTTP(uri=uri, status_code=response.status_code, headers=fields,
                    content=response.content if hasattr(response, 'content') else response.text.encode(),
                    complete=True, evidence_ids=[self.counter])
        saved = snapshot(data, 'content', directory, secrets(self.context.get('redfish', {})))
        self.write(dict(command, stage='received', response=saved))
        return response

    def route(self, name):
        if name not in self.routes:
            self.routes[name] = RedfishRoute(self.context, self.definition["command_routes"][name])
            self.routes[name].read = self.read
        return self.routes[name]

    def route_origin(self, name):
        return self.route(name).host

    def session(self, route, auth):
        key = (route.origin, auth)
        if key not in self.sessions:
            session = self.stack.enter_context(requests.Session())
            session.trust_env = False
            session.auth = None if auth == "none" else route._auth
            self.sessions[key] = session
        return self.sessions[key]

    def skip_step(self, number, judgement, reason):
        for key, item in self.report.items.items():
            if item["step_number"] == number:
                self.report._report(key, judgement, {"reason": reason})

    def block(self, reason):
        self.blocked = reason

    @contextmanager
    def step(self, number):
        if type(number) is not int or not 1 <= number <= len(self.methods):
            raise ValueError('Undeclared Step number')
        routes = self.context.get('_redfish_routes')
        if routes is not None:
            self.client = routes.get(self.methods[number - 1].get('route'))
        self.report.begin_step(number)
        self.write(dict(type='step_start',step=number))
        for event in ([] if self.named else self.history):
            if event['type']=='checkpoint' and event['step']==number and event['key'] in self.finished:
                self.report.checkpoint(event['key'], **event['result'])
        try:
            step = Step(self, self.methods[number - 1])
            yield step
            if step.observations:
                values = step.observations
                recorded = values[0] if len(values) == 1 else values
                operation = self.report.log.reported_operation
                if operation is None:
                    step.operation_result(actual=recorded)
                else:
                    operation['actual'] = dict(operation=operation.get('actual'), recorded=recorded)
        except Interrupted:
            raise
        except Exception as exc:
            if isinstance(exc, requests.RequestException) or isinstance(exc.__cause__, requests.RequestException):
                self.block('Communication incomplete')
                if self.report.log.managed_step:
                    self.report.log.reported_operation = dict(status='Not executed', reason=self.blocked)
                    self.report.log.end_step()
                raise
            if self.report.log.managed_step:
                expected = isinstance(exc, (getattr(self.module, 'CaseFailure', ValueError),
                                            ValueError, requests.RequestException))
                message = str(exc) or type(exc).__name__
                self.report.log.end_step(failure=message if expected else None,
                                         error=None if expected else message)
            raise
        if self.report.log.managed_step:
            self.report.log.end_step()
        self.write(dict(type='step_end', step=number))


def run_module(module, client, context, recovery=None):
    """Invoke the single author entry point. Only managed workers persist a journal."""
    history, write = recovery if recovery is not None else ([], lambda event: None)
    if context.get('_explicit') or explicit(module.TEST_CASE) or (
            hasattr(module.run, '__code__') and 'start' in module.run.__code__.co_names):
        from case_steps import execute
        return execute(module, client, context, history, write)
    with ExitStack() as stack:
        ctx = Context(module, client, context, history, write, stack)
        observations = {}
        error = ''
        try:
            observations = module.run(ctx) or {}
        except Interrupted:
            raise
        except (getattr(module, 'CaseFailure', ValueError), ValueError, requests.RequestException) as exc:
            ctx.block(str(exc))
        except Exception as exc:
            error = f'{type(exc).__name__}: {exc}'
        if ctx.pending:
            raise Interrupted('Replay ended before saved events')
        return ctx.report.finish(observations, blocked=ctx.blocked, error=error)
