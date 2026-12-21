"""Server-owned Task queues. All changes to admission or ownership start under BEGIN IMMEDIATE."""
import ipaddress
import json
import logging
import re
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy.orm import defer
from models import ExecutionBatch, ExecutionEvent, Task, TaskTestCase, TestCase
import task_environment as te
import plan_state as ps


def host(value):
    value = value.strip()
    if not value:
        return ''
    try:
        address = ipaddress.ip_address(value)
        return str(getattr(address, 'ipv4_mapped', None) or address)
    except ValueError:
        try:
            name = urlsplit(value if '://' in value else '//' + value).hostname
        except ValueError as error:
            raise ps.StateError('Invalid Connection address.') from error
        if not name:
            raise ps.StateError('Invalid Connection address.')
        try:
            address = ipaddress.ip_address(name)
            return str(getattr(address, 'ipv4_mapped', None) or address)
        except ValueError:
            return name.rstrip('.').casefold()


def resources(config):
    settings = te.normalize(config)
    for port in settings['lan_ports']:
        yield 'BMC LAN', host(port['ip']), None
    if settings['dut_os_host_ip'].strip():
        yield 'DUT OS', host(settings['dut_os_host_ip']), None
    command = settings['dut_connect_cmd'].strip()
    if settings['cs_host'].strip() and command:
        # A custom command without a recognisable port reserves the whole server.
        match = re.fullmatch(r'telnet\s+(?:0|localhost|127\.0\.0\.1)\s+(\d+)', command, re.I)
        yield 'Console', host(settings['cs_host']), int(match[1]) if match else None


def conflicts(session, task):
    requested = set(resources(task.environment_config))
    found = []
    for other in session.query(Task).filter(Task.execution_active.is_(True), Task.id != task.id):
        for kind, address, port in resources(other.environment_config):
            for key, target, number in requested:
                if address == target and kind == key and (number == port or None in (number, port)):
                    found.append(dict(task_id=other.id, name=other.name, resource=key,
                                      address=target + (f':{number}' if number else '')))
    return found


def assert_idle(task):
    if task.execution_active:
        raise ps.StateError('This Task is already active.', 409)


def report_definition(metadata, history):
    """Rebuild dynamic checkpoint declarations for the same attempt's report."""
    import copy
    result = copy.deepcopy(metadata)
    for event in history:
        if event['type'] == 'target':
            number, key = event['group']
            identity = json.dumps([number, key, event['target']], separators=(',', ':'))
            method = result['test_method'][number-1]
            method.setdefault('checkpoints', {})[identity] = {'expected': event['expected']}
    return result


def status(batch):
    if not batch:
        return {}
    return dict(execution_phase=batch.phase, prompt_id=batch.prompt_id,
                current_case_id=batch.snapshots[batch.cursor]['id'] if batch.cursor < len(batch.snapshots) else None)


def overview(session):
    # Task list polling should not read every Python snapshot.
    return {key: dict(execution_phase=phase, prompt_id=prompt)
            for key, phase, prompt in session.query(ExecutionBatch.task_id, ExecutionBatch.phase, ExecutionBatch.prompt_id)}


def info(batch):
    if not batch:
        return {}
    details = status(batch)
    details.update(interruption=batch.reason, input_prompt=batch.prompt, retry=bool(batch.recovery),
                   can_resume=True,
                   snapshot_parameters={c['id']:dict(settings=c['settings'], parameters=c['metadata'].get('parameters', {}))
                                        for c in batch.snapshots})
    return details


def freeze(tc, definition, settings):
    return dict(id=tc.system_id, name=tc.configured_name, module=tc.script_path+'.case',
                revision=tc.settings_revision or 0, modified_at=tc.modified_at, source=definition['source'],
                metadata=definition['metadata'], settings=settings)


def journal(session, batch, case_id, payload):
    session.add(ExecutionEvent(task_id=batch.task_id, case_id=case_id, attempt=batch.attempt,
                               payload=dict(payload, time=datetime.now(timezone.utc).isoformat())))


def events(session, batch, case_id, current=True):
    rows = session.query(ExecutionEvent).filter_by(task_id=batch.task_id, case_id=case_id)
    if current:
        rows = rows.filter_by(attempt=batch.attempt)
    return [r.payload for r in rows.order_by(ExecutionEvent.id)]


def record(factory, run, event):
    with factory() as s:
        ps.begin_write(s)
        task = ps.require(s, Task, run['task_id'])
        ps.check_execution_token(task, run['execution_token'])
        if task.execution_worker_id != run['session_id'] or task.execution_stop_requested:
            raise ps.StateError('Worker no longer owns this Task.', 409)
        batch = s.query(ExecutionBatch).options(defer(ExecutionBatch.snapshots)).filter_by(task_id=task.id).one()
        if event['type'] == 'log_path':
            batch.log_name = event['name']
        elif event['type'] == 'input_required':
            batch.phase = 'Waiting'
            batch.prompt_id = run['prompt_id'] = str(uuid.uuid4())
            batch.prompt = event['text']
        elif event['type'] == 'input_resolved':
            batch.phase = 'Running'
            batch.prompt_id = batch.prompt = None
        journal(s, batch, run['testcase_id'], event)
        s.commit()


def log_text(batch, workspace):
    if batch.log_name:
        path = Path(workspace, 'logs', Path(batch.log_name).name)
        if path.is_file():
            return path.read_text(encoding='utf-8', errors='replace')
    return ''


def advance(batch):
    batch.cursor += 1
    batch.prompt_id = batch.prompt = batch.reason = batch.log_name = batch.recovery = None
    batch.phase = 'Running'
    batch.attempt = 0


def pause(s, task, batch, reason):
    batch.phase = 'Interrupted'
    batch.reason = reason
    batch.prompt_id = batch.prompt = None
    task.execution_worker_id = None
    # Invalidate every old browser action and worker admission.
    task.execution_token = str(uuid.uuid4())
    if batch.cursor < len(batch.snapshots):
        journal(s, batch, batch.snapshots[batch.cursor]['id'], dict(type='interruption', reason=reason))


def restore(s):
    """Called at single-service startup, never automatically re-dispatch a command."""
    for batch in s.query(ExecutionBatch):
        task = s.get(Task, batch.task_id)
        task.execution_worker_id = None
        if task.execution_stop_requested or batch.cursor >= len(batch.snapshots):
            ps.finish_execution(s, task.id, task.execution_token)
        elif batch.phase != 'Interrupted':
            pause(s, task, batch, 'Service restarted. Verify the DUT before resuming.')


def resume(s, task, batch, action, workspace):
    if not batch or batch.phase != 'Interrupted' or task.execution_worker_id or task.execution_stop_requested:
        raise ps.StateError('This execution is no longer interrupted.', 409)
    if action not in ('checkpoint', 'restart', 'skip'):
        raise ps.StateError('Choose a recovery action.')
    item = batch.snapshots[batch.cursor]
    tc_id = item['id']
    history = events(s, batch, tc_id)
    pending = {}
    for event in history:
        if event['type']=='command':
            pending[event['key']] = event
    if action == 'restart' and any(e['stage']=='dispatching' and e['policy'] not in ('read_only','repeatable')
                                   for e in pending.values()):
        raise ps.StateError('Unknown command outcome. Verify before restarting.', 409)
    journal(s, batch, tc_id, dict(type='recovery', action=action))
    if action == 'skip':
        note = 'Execution interrupted. Skipped by operator.'
        ps.save_result(s, task.id, dict(id=tc_id, execution_token=task.execution_token, status='Block',
                       executed_at=datetime.now(timezone.utc).isoformat(), log_text=log_text(batch, workspace)+'\n'+note,
                       duration_ms=s.query(TaskTestCase).filter_by(task_id=task.id,testcase_id=tc_id).one().duration_ms,
                       result=dict(reason=note, recovery=events(s, batch, tc_id, False),
                                   report_definition=report_definition(item['metadata'], history), settings=item['settings'])))
        advance(batch)
    elif action == 'restart':
        batch.attempt += 1
    if batch.cursor >= len(batch.snapshots):
        ps.finish_execution(s, task.id, task.execution_token)
        return None
    batch.phase, batch.reason, batch.recovery = 'Running', None, action
    task.execution_token = str(uuid.uuid4())
    for row in s.query(TaskTestCase).filter_by(task_id=task.id, status='Running'):
        row.status='TBD'
    return task.execution_token


def dispatch(runtime, task_id, token):
    """One supervisor per batch. Only the owner of the live token may advance the cursor."""
    factory = runtime['DbSession']

    def supervise():
        try:
            while True:
                with factory() as s:
                    ps.begin_write(s)
                    task = ps.require(s, Task, task_id)
                    batch = s.get(ExecutionBatch, task_id)
                    if not batch or task.execution_token != token or batch.phase == 'Interrupted':
                        return
                    if task.execution_worker_id:
                        raise RuntimeError('Worker still active')
                    if task.execution_stop_requested or batch.cursor >= len(batch.snapshots):
                        ps.finish_execution(s, task_id, token)
                        s.commit()
                        return
                    case_id = batch.snapshots[batch.cursor]['id']
                with runtime['app'].app_context():
                    response = runtime['launch_case'](dict(task_id=task_id, testcase_id=case_id,
                                                           execution_token=token), managed=True)
                    if isinstance(response, tuple):
                        raise RuntimeError(response[0].get_json()['error'])
                    sid = response.get_json()['session_id']
                runtime['run_sessions'][sid]['thread'].join()
                # The evidence now lives in SQLite. Existing SSE readers hold their own reference.
                runtime['run_sessions'].pop(sid, None)
        except Exception as exc:
            logging.exception('Task supervisor failed')
            with factory() as s:
                ps.begin_write(s)
                task = s.get(Task, task_id)
                if task and task.execution_token == token and not task.execution_worker_id:
                    pause(s, task, s.get(ExecutionBatch, task_id), str(exc))
                    s.commit()

    threading.Thread(target=supervise, name='Task-'+task_id, daemon=True).start()
