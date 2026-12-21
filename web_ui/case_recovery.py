"""Durable operations for single-file run(ctx) Cases.

A Case re-enters run() after a crash. Rebuild Python locals by replaying acknowledged
responses and final observations, never by replaying an ambiguous write.
"""
import ast
import json
import re
from contextlib import ExitStack, contextmanager
from copy import deepcopy
from types import SimpleNamespace
from urllib.parse import urljoin

import requests
from redfish_route import RedfishRoute, _origin

from case_log import ReportedCase
from result_policy import declared_method_items
from plan_state import StateError


class Interrupted(Exception):
    pass


def preflight(config):
    """Check only routes declared for the current Case. Legacy scripts use the Redfish client."""
    from task_environment import normalize
    from dut_sources import Linux, local_ipmi
    from urllib.parse import urlsplit
    from console_helper import ConsoleClient
    environment=config['environment']
    settings=normalize(environment)
    meta=config['metadata']
    routes=meta.get('command_routes',{})
    steps = [step for step in meta.get('test_method', []) if isinstance(step, dict)]
    names = list(dict.fromkeys(step['route'] for step in steps if step.get('route')))
    redfish_ports = {}
    if not names or any(not step.get('route') and step.get('commands') for step in steps):
        redfish_ports[None] = settings['host']
    for name in names:
        route=routes.get(name,{})
        method=str(route.get('method','redfish')).lower()
        if method in ('redfish','ipmi','ipmi_lan'):
            port=re.search(r'port(\d+)$',str(route.get('lan_port','port1')))
            if not port or not 1<=int(port[1])<=len(settings['lan_ports']):
                raise Interrupted(f'{name}: required BMC LAN port is unavailable.')
            address=settings['lan_ports'][int(port[1])-1]['ip']
            url=address if '://' in address else 'https://'+address
            if method=='redfish':
                redfish_ports[name] = url
                continue
        try:
            if method in ('ipmi','ipmi_lan'):
                if not local_ipmi(['-I','lanplus','-H',urlsplit(url).hostname,'-U',settings['username'],
                                   '-E','mc','info'],settings['password']):
                    raise ValueError()
            elif method in ('console','dut_console') or (method=='kcs' and settings['cs_host']):
                console=ConsoleClient(environment)
                try:
                    console.connect()
                    if method=='kcs' and not console.exec_command('ipmitool mc info'):
                        raise ValueError()
                finally:
                    console.close()
            elif method in ('ssh','dut_os','kcs'):
                dut=Linux(settings)
                try:
                    if method=='kcs' and not dut.run('ipmitool mc info'):
                        raise ValueError()
                finally:
                    dut.client.close()
            else:
                raise Interrupted(f'{name}: unsupported connection method.')
        except Exception:
            raise Interrupted(f'{name}: {method} connection verification failed. Check Connection and Retry.') from None
    return redfish_ports


@contextmanager
def single_delivery(client, method):
    """A Redfish SDK call can retry internally on timeout, even for POST."""
    transport = getattr(getattr(client, '_c', client), '_session', None)
    if method in ('get', 'head') or transport is None:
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
    for index, step in enumerate(methods, 1):
        if (not isinstance(step, dict) or type(step.get('step_number')) is not int
                or step['step_number'] != index or not isinstance(step.get('step'), str)
                or not step['step'].strip()):
            raise StateError('Declare numbered steps in execution order.')
        if 'type' in step or 'records' in step:
            raise StateError('Omit Step type and records. Report observations with step.record().')
        if 'route' in step and (not isinstance(step['route'], str) or step['route'] not in routes
                                or not isinstance(routes[step['route']], dict)):
            raise StateError('Unknown command route.')
        checks = step.get('checkpoints', {})
        if not isinstance(checks, dict) or any(not isinstance(c, dict)
                or not isinstance(c.get('expected'), str) or not c['expected'].strip()
                for c in checks.values()):
            raise StateError('Checkpoints require a nonempty expected description.')
        if 'commands' not in step:
            continue
        if not isinstance(step['commands'], dict):
            raise StateError('Use a commands dictionary with run(ctx).')
        for key, spec in step['commands'].items():
            if isinstance(spec, dict) and 'description' in spec:
                raise StateError('Describe the operation in step, not in commands.')
            if not isinstance(key, str) or not key.strip() or not isinstance(spec, dict) or spec.get('recovery') not in POLICIES:
                raise StateError('Invalid command recovery policy.')
            if spec['recovery']=='verify_required':
                name = spec.get('verify','')
                if not isinstance(name, str) or name not in ({'platform.'+k for k in CHECKS} | {'case.'+k for k in functions}):
                    raise StateError('Unknown command verification method.')

    try:
        list(declared_method_items(methods))
    except (KeyError, AttributeError, TypeError, ValueError) as error:
        raise StateError('Invalid or duplicate checkpoint declaration.') from error


def scrub(value):
    if isinstance(value,dict):
        return {k:'[redacted]' if re.search('password|token|authorization|cookie|secret',k,re.I)
                else scrub(v) for k,v in value.items()}
    if isinstance(value,list):
        return [scrub(v) for v in value]
    return value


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
        if key in self.ctx.restored:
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
        response = session.get(target, headers=headers, verify=True if auth == "none" else self.route._verify,
                               timeout=timeout, allow_redirects=False)
        archive = headers and headers.get("Accept") == "*/*"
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
        key = json.dumps([self.number,command_id or [method,uri],target_id], separators=(',',':'))
        if key in self.used:
            raise Interrupted('Repeated command identity. Supply a stable target_id.')
        self.used.add(key)
        command = dict(type='command',key=key,policy=policy,method=method,uri=uri)
        previous = ctx.commands.get(key)
        if previous:
            if previous['uri']!=uri or previous['method']!=method:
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
        self.write=lambda event:write(scrub(event))
        self.commands={e['key']:e for e in history if e['type']=='command'}
        self.finished={e['key'] for e in history if e['type']=='checkpoint' and e['final']}
        self.restored = self.finished.copy()
        self.report = ReportedCase(context, self.definition, getattr(module, 'CaseFailure', AssertionError))
        for event in history:
            if event['type']=='target':
                number,key=event['group']
                identity=json.dumps([number,key,event['target']],separators=(',',':'))
                self.methods[number-1].setdefault('checkpoints',{})[identity]={'expected':event['expected']}
        self.report.items=dict(declared_method_items(self.methods))
        self.report.log.declare_methods(self.methods)

    def route(self, name):
        if name not in self.routes:
            self.routes[name] = RedfishRoute(self.context, self.definition["command_routes"][name])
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
        for event in self.history:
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
        return ctx.report.finish(observations, blocked=ctx.blocked, error=error)
