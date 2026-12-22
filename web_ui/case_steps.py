"""Explicit lifecycle for synchronous run(ctx). Events are durable before state advances."""
import json
import traceback
import unicodedata
from contextlib import ExitStack
from copy import deepcopy

from case_events import CaseError, PlatformError, Interrupted, Journal, mask, secrets, digest

MISSING = object()


def text(value):
    return isinstance(value, str) and bool(value.strip())


def valid_id(value, private):
    return (text(value) and value == value.strip() and mask(value, private) == value
            and not any(unicodedata.category(c).startswith('C') for c in value))


def judgement(rows, completed):
    values = {o['judgement'] for o in rows}
    if 'FAIL' in values:
        return 'FAIL'
    if completed:
        return 'C-PASS' if 'C-PASS' in values else 'PASS'


def final_result(steps, blocked, error=None, *, waived=False, stopped=False):
    items = [cp for step in steps for cp in step['checkpoints'].values()]
    if any(o['judgement'] == 'FAIL' for cp in items for o in cp['observations']):
        return 'FAIL'
    if error:
        return 'Error'
    if waived:
        return 'Block'
    if stopped:
        return 'NR'
    if blocked or any(s['status'] not in ('Completed', 'Skipped') for s in steps + items):
        return 'Block'
    accepted = {c['judgement'] for c in items if c['status'] == 'Completed'}
    if 'C-PASS' in accepted:
        return 'C-PASS'
    return 'PASS' if 'PASS' in accepted else 'Block'


class Checkpoint:
    def __init__(self, step, key, declaration):
        self.step, self.key, self.ctx = step, key, step.ctx
        self.required = declaration['target_required']
        self.state = dict(status='Pending', expected=declaration['expected'],
                          judgement=None, observations=[])

    def _change(self, status, reason=MISSING):
        self.step.running()
        old = self.state['status']
        rows = self.state['observations']
        if status == 'Running':
            allowed = old == 'Pending'
        elif status in ('Skipped', 'Not executed'):
            allowed = old in ('Pending', 'Running') and not rows
        else:
            allowed = old == 'Running' and rows
        self.ctx.require(allowed, f'{self.key}: invalid transition {old} to {status}')
        data = dict(status=status)
        if reason is not MISSING:
            self.ctx.require(text(reason), 'Reason required')
            data['reason'] = reason
        if status in ('Completed', 'Incomplete'):
            data['judgement'] = judgement(rows, status == 'Completed')
        self.ctx.event('cp_start' if status == 'Running' else 'cp_finish',
                       step=self.step.number, key=self.key, **data)
        self.state.update(data)

    def start(self):
        self._change('Running')

    def finish(self):
        self._change('Completed')

    def skip(self, reason):
        self._change('Skipped', reason)

    def not_executed(self, reason):
        self._change('Not executed', reason)

    def incomplete(self, reason):
        self._change('Incomplete', reason)

    def observe(self, judgement, *, actual=MISSING, expected=MISSING, target_id=MISSING,
                evidence_ids=(), reason=MISSING, note=MISSING):
        self.step.running()
        ctx = self.ctx
        ctx.require(self.state['status'] == 'Running', 'Observation outside Running Checkpoint')
        ctx.require(judgement in ('PASS', 'C-PASS', 'FAIL'), 'Invalid Judgement')
        ctx.require(actual is not MISSING, 'Actual required')
        ctx.require(judgement != 'FAIL' or text(reason), 'FAIL requires Reason')
        ctx.require(judgement != 'C-PASS' or text(note), 'C-PASS requires Note')
        ctx.require(self.required == (target_id is not MISSING), 'Unexpected or missing Target ID')
        if self.required:
            ctx.require(valid_id(target_id, ctx.journal.private), 'Invalid Target ID')
        ctx.require(isinstance(evidence_ids, (list, tuple)) and all(
            isinstance(i, str) and i in ctx.evidence for i in evidence_ids), 'Unknown Evidence ID')
        rows = self.state['observations']
        data = dict(step=self.step.number, key=self.key, judgement=judgement, actual=actual,
                    evidence_ids=list(evidence_ids), sequence=len(rows)+1,
                    observation_id=f'OBS{ctx.count+1:03d}')
        for name, value in [('target_id', target_id), ('expected', expected),
                            ('reason', reason), ('note', note)]:
            if value is not MISSING:
                if name in ('reason', 'note'):
                    ctx.require(isinstance(value, str), 'Reason and Note require strings')
                data[name] = value
        event = ctx.event('observation', **data)
        ctx.count += 1
        rows.append(dict(event['data'], timestamp=event['timestamp']))


class Step:
    def __init__(self, ctx, declaration):
        self.ctx, self.declaration = ctx, declaration
        self.number = declaration['step_number']
        self.checks = {k: Checkpoint(self, k, v) for k, v in declaration.get('checkpoints', {}).items()}
        self.state = dict(step_number=self.number, status='Pending', records=[],
                          checkpoints={k: cp.state for k, cp in self.checks.items()})
        self.redfish, self.ipmi, self.shell = ctx.tools.for_step(self)

    def checkpoint(self, key):
        self.ctx.require(isinstance(key, str) and key in self.checks, 'Undeclared Checkpoint')
        return self.checks[key]

    def running(self):
        self.ctx.require(self.state['status'] == 'Running', f'Step {self.number} is not running')

    def start(self):
        self.ctx.require(self.number == self.ctx.next and self.state['status'] == 'Pending',
                         'Steps must start once in declaration order')
        self.ctx.event('step_start', step=self.number)
        self.state['status'] = 'Running'

    def skip(self, reason):
        self.ctx.dispose(self.number, self.number, 'Skipped', reason)

    def not_executed(self, reason):
        self.ctx.dispose(self.number, self.number, 'Not executed', reason)

    def record(self, value):
        self.running()
        event = self.ctx.event('record', step=self.number, value=value)
        self.state['records'].append(event['data']['value'])

    def outcome(self, outcome, *, actual=MISSING, reason=MISSING, note=MISSING):
        self.running()
        check = self.ctx.require
        check('outcome' not in self.state and not self.ctx.tools.busy, 'Outcome already set or command pending')
        check(outcome in ('Success', 'Failure'), 'Invalid Outcome')
        if outcome == 'Failure':
            check(text(reason) and text(note), 'Failure requires both Reason and Note')
        else:
            check(reason is MISSING, 'Success cannot include Reason')
        check(note is MISSING or isinstance(note, str), 'Invalid Note')
        data = dict(outcome=outcome)
        for k, v in [('actual', actual), ('reason', reason), ('note', note)]:
            if v is not MISSING:
                data[k] = v
        self.state['outcome'] = self.ctx.event('outcome', step=self.number, result=data)['data']['result']

    def finish(self):
        self.running()
        self.ctx.require('outcome' in self.state, 'Missing Outcome')
        self.ctx.require(all(c.state['status'] not in ('Pending', 'Running') for c in self.checks.values()),
                         'Unfinished Checkpoint')
        self.ctx.event('step_finish', step=self.number)
        self.state['status'] = 'Completed'
        self.ctx.next += 1


class Context:
    def __init__(self, module, environment, journal, stack, client):
        from case_commands import Tools
        from case_recovery import Verification
        self.parameters = deepcopy(environment.get('case_settings') or {})
        self.journal, self.require = journal, journal.require
        self.next, self.count = 1, 0
        self.evidence, self.blocks, self.cleanups = {}, [], {}
        self.verification = Verification()
        self.tools = Tools(self, module, environment, stack, client)
        self.steps = [Step(self, s) for s in deepcopy(module.TEST_CASE['test_method'])]

    def event(self, kind, **values):
        self.require(not self.tools.verifying, 'Verification is read-only')
        return self.journal.accept(kind, values)

    def step(self, number):
        self.require(type(number) is int and 1 <= number <= len(self.steps), 'Undeclared Step')
        return self.steps[number-1]

    def register_cleanup(self, key, **options):
        from case_cleanup import register
        register(self, key, **options)

    def restore_cleanup(self, key):
        from case_cleanup import normal_restore
        normal_restore(self, key)

    def route_origin(self, name):
        return self.tools.route(name).host

    def block(self, reason):
        self.require(text(reason), 'Block requires Reason')
        self.event('block', reason=reason)
        self.blocks.append(reason)

    def dispose(self, start, end, status, reason):
        self.require(start == self.next and start <= end and text(reason) and
                     self.steps[start-1].state['status'] == 'Pending', 'Expected Pending Steps and Reason')
        self.event('dispose', first=start, last=end, status=status, reason=reason)
        for step in self.steps[start-1:end]:
            step.state.update(status=status, reason=reason)
            for cp in step.checks.values():
                cp.state.update(status=status, reason=reason)
        self.next = end+1

    def skip_remaining(self, reason):
        self.dispose(self.next, len(self.steps), 'Skipped', reason)

    def not_executed_remaining(self, reason):
        self.dispose(self.next, len(self.steps), 'Not executed', reason)

    def input(self, prompt):
        previous = self.journal.peek()
        self.require(not self.tools.busy, 'Input while command pending')
        value = None if previous else input(prompt)
        from case_events import SECRET
        event = self.journal.accept('input', dict(prompt=prompt),
            generated=dict(value='[redacted]' if SECRET.search(prompt) else value))
        if previous and '[redacted]' in str(event['generated']['value']):
            self.journal.abort(Interrupted('Input unavailable for replay'))
        return event['generated']['value'] if previous else value


def result(ctx, error=None, **flags):
    steps = [s.state for s in ctx.steps] if ctx else []
    blocks = ctx.blocks if ctx else []
    status = final_result(steps, blocks, error, **flags)
    if error:
        for step in steps:
            for item in [step, *step['checkpoints'].values()]:
                if item['status'] == 'Running':
                    item['status'] = 'Error'
    notes = [o['note'] for step in steps for cp in step['checkpoints'].values()
             for o in cp['observations'] if o['judgement'] == 'C-PASS']
    return dict(status=status, steps=steps, blocked=blocks, error=error,
                note='\n'.join(dict.fromkeys(notes)), evidence=ctx.evidence if ctx else {})


def progress(methods, history, terminal):
    """Project a stopped/interrupted worker from acknowledged data, without importing its Case."""
    from case_events import Journal
    events = Journal(history, None, ()).events
    steps = [dict(step_number=n, status='Pending', records=[], checkpoints={
        key: dict(status='Pending', judgement=None, expected=cp['expected'], observations=[])
        for key, cp in method.get('checkpoints', {}).items()}) for n, method in enumerate(methods, 1)]
    blocked, notes, evidence = [], [], {}
    for event in events:
        data, kind = event['data'], event['type']
        if kind == 'command' and event.get('generated', {}).get('evidence_ids'):
            evidence[event['generated']['evidence_ids'][-1]] = event
        elif kind == 'dispose':
            for step in steps[data['first']-1:data['last']]:
                for item in [step, *step['checkpoints'].values()]:
                    item.update(status=data['status'], reason=data['reason'])
        elif kind == 'block':
            blocked.append(data['reason'])
        elif kind in ('step_start','step_finish','record','outcome','cp_start','cp_finish','observation'):
            step = steps[data['step']-1]
            if kind in ('step_start','step_finish'):
                step['status'] = 'Running' if kind == 'step_start' else 'Completed'
            elif kind == 'record':
                step['records'].append(data['value'])
            elif kind == 'outcome':
                step['outcome'] = data['result']
            else:
                cp = step['checkpoints'][data['key']]
                if kind == 'observation':
                    cp['observations'].append(dict(data, timestamp=event['timestamp']))
                    if data['judgement'] == 'C-PASS':
                        notes.append(data['note'])
                else:
                    cp.update({k:v for k,v in data.items() if k not in ('step','key')})
    for step in steps:
        for item in [step, *step['checkpoints'].values()]:
            if item['status'] == 'Running':
                item['status'] = terminal
    finished = bool(events and events[-1]['type'] == 'final')
    return dict(steps=steps, blocked=blocked, evidence=evidence, note='\n'.join(dict.fromkeys(notes)),
                status=final_result(steps, blocked, stopped=not finished))


def execute(module, client, environment, history, write):
    private = secrets({k: environment.get(k) for k in ('redfish', 'console_server', 'dut_os', 'case_settings')})
    ctx = journal = None
    try:
        journal = Journal(history, write, private)
        with ExitStack() as stack:
            ctx = Context(module, environment, journal, stack, client)
            identity = dict(definition=digest(module.TEST_CASE), settings=digest(ctx.parameters),
                            source=environment.get('_source_id'), resources=ctx.tools.resources())
            if journal.peek() and journal.peek()['data'] != identity:
                raise Interrupted('Snapshot or resource identity changed')
            journal.accept('begin', identity, generated=dict(scope=ctx.tools.scope))
            # Re-enter the snapshot using saved operator inputs, even for built-in input().
            if hasattr(module.run, '__globals__'):
                namespace = module.run.__globals__
                if 'input' not in namespace:
                    namespace['input'] = ctx.input
                    stack.callback(namespace.pop, 'input', None)
            observations = module.run(ctx)
            ctx.require(ctx.next == len(ctx.steps)+1, 'Case returned with unhandled Steps')
            ctx.require(not journal.peek() or journal.peek()['type'] == 'final', 'Replay ended early')
        summary = result(ctx)
        ctx.event('final', status=summary['status'])
        if journal.peek():
            raise PlatformError('Unexpected events after Final Result')
    except Exception as exc:
        exc = (journal and journal.failure) or exc
        if isinstance(exc, Interrupted):
            raise exc
        frame = traceback.extract_tb(exc.__traceback__)[-1:]
        error = dict(source='Platform Error' if isinstance(exc, PlatformError) else 'Case Error',
                     message=f'{type(exc).__name__}: {exc}',
                     location=f'{frame[0].name}:{frame[0].lineno}' if frame else '')
        summary = result(ctx, error)
    if isinstance(locals().get('observations'), dict) and not summary.get('error'):
        summary['observations'] = observations
    summary = mask(summary, private)
    environment['case_result'] = summary
    environment['_tc_status'] = summary['status'].upper()
    log = environment.get('log')
    environment['_deferred'] = bool(ctx and any(c['state'] != 'Completed' for c in ctx.cleanups.values()))
    from case_projection import project
    project(summary, module.TEST_CASE['test_method'], log)
    if log and not environment['_deferred']:
        reason = summary['reason']
        log.finish(summary['status'], reason, note=summary['note'] or None)
    return summary
