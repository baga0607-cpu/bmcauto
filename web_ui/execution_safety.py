"""Persistent Task ownership and cleanup state machine. Mutations run under BEGIN IMMEDIATE."""
import json
import os
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

import execution_batch as batches
import plan_state as ps
import task_environment as te
from models import ExecutionBatch, ResourceLock, SafetyEvent, Task, TaskTestCase, TestCase


def now():
    return datetime.now(timezone.utc).isoformat()


def require(ok, message):
    if not ok:
        raise ps.StateError(message, 409)


def live(s, task_id):
    return s.query(ResourceLock).filter_by(live_task_id=task_id).one_or_none()


def audit(s, lock, action, **values):
    lock.challenge = None
    s.add(SafetyEvent(run_id=lock.run_id, created=now(), payload=dict(action=action, **values)))


def resources(task):
    return [list(key) for key in batches.resources(task.environment_config)]


def acquire(s, task):
    require(not live(s, task.id), 'Task has a retained resource lock.')
    lock = ResourceLock(task_id=task.id, live_task_id=task.id, owner=task.execution_token,
                        run_id=str(uuid.uuid4()), state='Active', resources=resources(task), created=now())
    s.add(lock)
    s.flush()
    audit(s, lock, 'acquired')
    return lock


def owner(s, task):
    lock = live(s, task.id)
    require(lock and lock.state == 'Active' and lock.owner and lock.owner == task.execution_token,
            'Invalid resource ownership.')
    return lock


def rotate(s, task):
    lock = owner(s, task)
    lock.owner = task.execution_token = str(uuid.uuid4())
    lock.challenge = None
    return task.execution_token


def top(lock):
    return next((c for c in reversed(lock.stack) if c['state'] not in ('Completed','Waived')), None)


def waived(lock):
    return any(c['state'] == 'Waived' for c in lock.stack)


def transition(s, lock, state, reason, **extra):
    item = top(lock)
    require(item, 'No outstanding Cleanup.')
    changed = dict(item, state=state, reason=reason, **extra)
    lock.stack = [changed if c is item else c for c in lock.stack]
    audit(s, lock, 'cleanup', key=item['key'], case_id=item['case_id'], state=state, reason=reason)


def record(s, task, batch, case_id, event):
    lock = owner(s, task)
    kind = event['type']
    if kind == 'cleanup_register':
        item = dict(event['data'], case_id=case_id, attempt=batch.attempt, state='Pending')
        require(not any(c['key'] == item['key'] and c['case_id'] == case_id and
                        c['attempt'] == batch.attempt for c in lock.stack), 'Duplicate Cleanup.')
        lock.stack = lock.stack + [item]
        audit(s, lock, 'register', key=item['key'], case_id=case_id)
    elif kind == 'cleanup_state':
        item, data = top(lock), event['data']
        require(item and item['key'] == data['key'] and item['case_id'] == case_id and
                (item['state'],data['state']) in {('Pending','Running'),('Running','Completed'),
                                                  ('Running','Blocked'),('Running','Failed')},
                'Invalid Cleanup transition.')
        transition(s, lock, data['state'], data.get('reason',''))


def close(s, task):
    lock = owner(s, task)
    require(not (task.execution_worker_id or lock.orphan or top(lock) or lock.pending_result),
            'Safety work remains.')
    lock.owner = None
    if waived(lock):
        lock.state = 'Held'
        audit(s, lock, 'retained')
    else:
        lock.live_task_id = None
        lock.state = 'Released'
        audit(s, lock, 'released')


def startup(s, task, batch):
    lock = live(s, task.id) or acquire(s, task)
    if not batch:
        lock.orphan = True
        lock.state, lock.owner = 'Held', None
        audit(s, lock, 'legacy_interrupted')
        return
    if task.execution_worker_id:
        lock.orphan = True
    item = top(lock)
    if item and item['state'] == 'Running':
        transition(s, lock, 'Blocked', 'Worker lost during restoration')
    if batch.cursor >= len(batch.snapshots) and not (lock.orphan or lock.intervention):
        ps.finish_execution(s, task.id, task.execution_token)
        return
    if lock.pending_result or top(lock) or lock.orphan:
        lock.intervention = True
    batches.pause(s, task, batch, 'Service restarted. Verify worker, resources and DUT before resuming.')


def history(s, batch):
    if batch.cursor >= len(batch.snapshots):
        return []
    return batches.events(s, batch, batch.snapshots[batch.cursor]['id'])


def stage(s, task, batch, data):
    lock = owner(s, task)
    items = [c for c in lock.stack if c['case_id'] == data['id'] and c['attempt'] == batch.attempt]
    if items:
        data['result'].update(cleanup=items, resource_run_id=lock.run_id)
    error = data['result'].get('error') or {}
    if not items and not (isinstance(error, dict) and error.get('source') == 'Platform Error'):
        return False
    lock.pending_result = {k:v for k,v in data.items() if k != 'execution_token'}
    batch.phase = 'Cleanup'
    return True


def prepare(s, task, batch, workspace, *, worker_error=False):
    """Called only after the test process exits or an operator stops a paused Case."""
    lock = owner(s, task)
    if not (lock.pending_result or top(lock) or lock.orphan):
        return False
    if lock.orphan or batches.unresolved(history(s, batch)):
        batches.pause(s, task, batch, 'Verify stopped workers and unresolved commands first.')
        return True
    if not lock.pending_result:
        case = batch.snapshots[batch.cursor]
        row = s.query(TaskTestCase).filter_by(task_id=task.id, testcase_id=case['id']).one()
        summary = batches.stopped_result(batch, history(s, batch))
        status = ps.canonical_status(summary.get('status','NR'))
        if worker_error and not task.execution_stop_requested:
            summary['error'] = dict(source='Platform Error', message='Worker exited before completing the Case')
            if status != 'Failed':
                status = 'Error'
        if not task.execution_stop_requested and status == 'TBD':
            status = 'Block'
        lock.pending_result = dict(id=case['id'], status=status, result=dict(summary, status=status),
                                   duration_ms=row.duration_ms, executed_at=now(),
                                   log_text=batches.log_text(batch, workspace))
    item = top(lock)
    if item and item['state'] == 'Running':
        transition(s, lock, 'Blocked', 'Normal restore interrupted')
    if item and (item['state'] != 'Pending' or waived(lock)):
        lock.intervention = True
        batches.pause(s, task, batch, 'Cleanup requires verification.')
    else:
        batch.phase = 'Cleanup'
    return True


def publish(s, task, batch, lock, root, workspace):
    import cleanup_log
    import single_case as sc
    data = dict(lock.pending_result)
    case = batch.snapshots[batch.cursor]
    current = ps.require(s, TestCase, data['id'])
    items = [c for c in lock.stack if c['case_id'] == data['id'] and c['attempt'] == batch.attempt]
    result = dict(data['result'], cleanup=items, resource_run_id=lock.run_id,
                  recovery=batches.events(s, batch, case['id'], False),
                  report_definition=batches.report_definition(case['metadata'], history(s, batch)),
                  modified_at=case['modified_at'], plan_settings_revision=case['revision'], settings=case['settings'])
    if waived(lock) and data['status'] not in ('Failed','Error'):
        data['status'] = 'Block'
    result['status'] = data['status']
    data['result'] = result
    if items and batch.log_name:
        cleanup_log.finalize(data, case['metadata']['test_method'], batch.log_name)
    ps.save_result(s, task.id, dict(data, execution_token=task.execution_token))
    row = s.query(TaskTestCase).filter_by(task_id=task.id, testcase_id=data['id']).one()
    if items and batch.log_name:
        cleanup_log.stage_file(s, workspace, row, batch.log_name)
    if json.loads(current.settings_json or '{}') != case['settings']:
        row.mark_for_retest('Parameter Modified')
    if sc.script_file(root,current).read_text(encoding='utf-8') != case['source']:
        row.mark_for_retest('Case Modified')
    lock.pending_result = None
    batches.advance(batch)
    platform_error = (result.get('error') or {}).get('source') == 'Platform Error'
    if task.execution_stop_requested or waived(lock) or (batch.cursor == len(batch.snapshots) and not platform_error):
        ps.finish_execution(s, task.id, task.execution_token)
    elif lock.intervention or platform_error:
        lock.intervention = True
        batch.recovery = 'safety_resume'
        batches.pause(s, task, batch, 'Confirm recovery and Resume before the next Case.')


def cleanup_turn(runtime, task_id, token):
    """Commit Running before the new child starts. Never hold SQLite during device I/O."""
    factory = runtime['DbSession']
    sid = str(uuid.uuid4())

    def check(s, worker):
        ps.begin_write(s)
        task = ps.require(s, Task, task_id)
        ps.check_execution_token(task, token)
        batch = s.get(ExecutionBatch, task_id)
        lock = owner(s, task)
        require(batch.phase == 'Cleanup' and task.execution_worker_id == worker and not lock.orphan
                and lock.pending_result and not batches.unresolved(history(s, batch)), 'Cleanup ownership changed.')
        return task, batch, lock

    with factory() as s:
        task, batch, lock = check(s, None)
        item = top(lock)
        if not item:
            publish(s, task, batch, lock, runtime['MAIN_PROGRAM_DIR'], runtime['WORKSPACE_DIR'])
            s.commit()
            return
        require(resources(task) == lock.resources and item['state'] == 'Pending', 'Check device resources.')
        case = batch.snapshots[batch.cursor]
        require(item['case_id'] == case['id'] and item['attempt'] == batch.attempt, 'Case changed.')
        config = dict(cleanup=dict(item=item, check_only=batch.recovery == 'recheck'),
                      environment=te.configuration(task.environment_config), settings=case['settings'],
                      module=case['module'], snapshot=case['source'], name=case['name'],
                      root=str(runtime['MAIN_PROGRAM_DIR']), session_id=sid,
                      framework_root=str(Path(runtime['BASE_DIR']).parent / 'main_program'),
                      log_path=str(Path(runtime['WORKSPACE_DIR'], 'logs', batch.log_name or 'cleanup.log')))
        transition(s, lock, 'Running', 'Checking device')
        task.execution_worker_id = sid
        s.commit()

    def persist(event):
        with factory() as s:
            _, _, lock = check(s, sid)
            if event['type'] == 'command' and event['data']['policy'] != 'read_only':
                current = top(lock)
                unknown = event['data']['stage'] in ('dispatching', 'uncertain')
                lock.stack = [dict(c, unsettled=unknown) if c is current else c for c in lock.stack]
            audit(s, lock, 'evidence', key=item['key'], case_id=item['case_id'], event=event)
            s.commit()

    run = dict(stop_requested=False, cancel_event=threading.Event(), record=persist)
    deadline = threading.Timer(300, run['cancel_event'].set)
    deadline.daemon = True
    deadline.start()
    try:
        state, reason = runtime['run_case_worker'](config, run, lambda message: None)
        if state not in ('Completed','Failed','Blocked'):
            state, reason = 'Blocked', 'Invalid restore response'
    except Exception as error:
        state, reason = 'Blocked', 'Cleanup worker failed (' + type(error).__name__ + ')'
    finally:
        deadline.cancel()
    with factory() as s:
        task, batch, lock = check(s, sid)
        task.execution_worker_id = None
        transition(s, lock, state, reason, unsettled=bool(state != 'Completed' and top(lock).get('unsettled')))
        batch.recovery = None
        if state != 'Completed' or (waived(lock) and top(lock)):
            lock.intervention = True
            batches.pause(s, task, batch, 'Cleanup requires operator review. ' + reason)
        s.commit()

def provisional(lock):
    status = (lock.pending_result or {}).get('status')
    return status if status in ('Failed','Error') else None


def authorized(actor):
    allowed = os.environ.get('BMC_SAFETY_OPERATORS','').split(',')
    return bool(actor and actor in {v.strip() for v in allowed})


def available_actions(task, lock, batch, unknown):
    if task.execution_worker_id:
        return []
    if lock.state == 'Held' and not task.execution_active:
        return ['release']
    if not batch or batch.phase != 'Interrupted':
        return []
    if lock.orphan:
        return ['verify_stopped']
    item = top(lock)
    unsettled = item and item.get('unsettled')
    actions = ['resolve_write'] if task.execution_stop_requested and (unknown or unsettled) else []
    if unknown:
        return actions
    if item and item['state'] in ('Pending','Blocked','Failed'):
        actions.append('recheck')
        if not unsettled:
            actions.append('retry')
            if item.get('manual_check'):
                actions.append('manual')
            actions.append('waive')
    elif not item and lock.intervention and (lock.pending_result or not (task.execution_stop_requested or waived(lock))):
        actions.append('resume')
    return actions


def latest(s,task_id):
    return live(s,task_id) or s.query(ResourceLock).filter_by(task_id=task_id).order_by(
        ResourceLock.created.desc()).first()


def describe(s, task, actor=None):
    lock = latest(s,task.id)
    if not lock:
        return {}
    batch = s.get(ExecutionBatch,task.id)
    events = history(s,batch) if batch and batch.cursor < len(batch.snapshots) else []
    unknown = batches.unresolved(events)
    actions = available_actions(task, lock, batch, unknown)
    snapshot = (lock.pending_result or {}).get('result') or {}
    if not snapshot and any(e.get('type') == 'begin' for e in events):
        from case_steps import progress
        from case_events import PlatformError
        try:
            methods = batch.snapshots[batch.cursor]['metadata']['test_method']
            snapshot = progress(methods, events, 'Interrupted' if batch.phase == 'Interrupted' else 'Running')
        except (PlatformError, KeyError, IndexError, ValueError, TypeError):
            snapshot = dict(error=dict(source='Platform Error', message='Invalid recovery data'))
    progress_view = {k:snapshot[k] for k in ('steps','blocked','error') if k in snapshot}
    return dict(run_id=lock.run_id, state=lock.state, resources=lock.resources, cleanup=lock.stack,
                progress=progress_view, actions=actions if authorized(actor) else [],
                operator_required=bool(actions and not authorized(actor)),
                execution_token=task.execution_token, phase=batch.phase if batch else None,
                stop_requested=bool(task.execution_stop_requested),
                provisional_status=provisional(lock), orphan=lock.orphan,
                unresolved=unknown or bool((top(lock) or {}).get('unsettled')), intervention=lock.intervention,
                audit=[dict(e.payload, time=e.created) for e in s.query(SafetyEvent).filter_by(
                    run_id=lock.run_id).order_by(SafetyEvent.id)])


def act(s, task, data, runtime, actor):
    from case_steps import text
    from case_events import mask, secrets
    if not authorized(actor):
        raise ps.StateError('Authenticated safety operator required.',403)
    lock = live(s, task.id)
    require(lock and lock.run_id == data.get('run_id') and not task.execution_worker_id,
            'Inactive run or worker still running.')
    action = data.get('action')
    fields = ['reason','evidence']
    if action in ('waive','release'):
        fields.append('disposition')
    require(all(text(data.get(k)) for k in fields), 'Reason, evidence and applicable disposition required.')
    details = mask({k:data[k] for k in fields}, secrets(te.normalize(task.environment_config)))
    require('[redacted]' not in str(details), 'Remove secrets from safety evidence.')
    item = top(lock)
    batch = s.get(ExecutionBatch, task.id)
    if action == 'release':
        require(lock.state == 'Held' and not task.execution_active and not item and not lock.pending_result
                and not batch and data.get('workers_stopped') is True and data.get('connections_closed') is True
                and data['disposition'] in ('verified_safe','isolated','repair','scrapped','replaced','reassigned'),
                'Verify physical disposition, workers and connections before release.')
    else:
        ps.check_execution_token(task,data.get('execution_token'))
        owner(s,task)
        require(batch and batch.phase == 'Interrupted', 'Task must be interrupted.')
        if action == 'verify_stopped':
            require(lock.orphan and data.get('workers_stopped') is True and data.get('connections_closed') is True,
                    'Confirm workers and connections are closed.')
            lock.orphan = False
        require(not lock.orphan, 'Verify worker termination first.')
        if action == 'resolve_write':
            unknown = batches.unresolved(history(s,batch))
            require(task.execution_stop_requested and (unknown or (item and item.get('unsettled')))
                    and data.get('settled') is True, 'Stop and verify all outstanding writes first.')
            if item and item.get('unsettled'):
                transition(s,lock,item['state'],details['reason'],unsettled=False)
            if unknown:
                batches.journal(s,batch,batch.snapshots[batch.cursor]['id'],dict(type='write_resolved',actor=actor,**details))
            s.flush()
        elif action == 'resume':
            require(lock.intervention and (not task.execution_stop_requested or lock.pending_result) and not top(lock)
                    and (not waived(lock) or lock.pending_result) and not batches.unresolved(history(s,batch)),
                    'Safety work remains.')
            lock.intervention = False
            batch.phase, batch.reason, batch.recovery = ('Cleanup' if lock.pending_result else 'Running'), None, None
            if not lock.pending_result:
                for row in s.query(TaskTestCase).filter_by(task_id=task.id, status='Running'):
                    row.status = 'TBD'
        elif action != 'verify_stopped':
            require(action in ('manual','waive','retry','recheck') and item and item['key'] == data.get('key')
                    and item['state'] in ('Pending','Failed','Blocked') and not batches.unresolved(history(s,batch)),
                    'Check the most recent unresolved Cleanup first.')
            require(not item.get('unsettled') or action == 'recheck', 'Verify the outstanding restore command first.')
            details['key'] = item['key']
            if action == 'manual':
                require(item.get('manual_check') and data.get('verified') is True
                        and data.get('criteria') == item['manual_check'], 'Manual verification not established.')
                details['criteria'] = item['manual_check']
            if action == 'waive' and item['state'] == 'Pending':
                require(text(data.get('impossible')), 'Document why this Pending item cannot run.')
                details['impossible'] = mask(data['impossible'],secrets(te.normalize(task.environment_config)))
    if action in ('waive','release'):
        binding = dict(action=action,actor=actor,details=details)
        if not data.get('confirmation'):
            nonce = str(uuid.uuid4())
            lock.challenge = dict(nonce=nonce, binding=binding)
            return dict(confirmation=nonce, **binding), None
        require(lock.challenge == dict(nonce=data['confirmation'],binding=binding), 'Confirmation expired or changed.')
    audit(s,lock,action,actor=actor,**details)
    if action == 'release':
        lock.live_task_id, lock.state, lock.orphan = None, 'Released', False
        return dict(status='Released'), None
    if action in ('retry','recheck','manual','waive'):
        lock.intervention = True
        if not lock.pending_result:
            prepare(s,task,batch,runtime['WORKSPACE_DIR'])
        state = {'manual':'Completed','waive':'Waived'}.get(action,'Pending')
        transition(s,lock,state,details['reason'])
        if waived(lock) and top(lock) and action in ('manual','waive'):
            batch.phase = 'Interrupted'
        else:
            batch.phase, batch.reason, batch.recovery = 'Cleanup', None, action
    elif action in ('resolve_write','verify_stopped') and task.execution_stop_requested:
        if not prepare(s,task,batch,runtime['WORKSPACE_DIR']):
            ps.finish_execution(s,task.id,task.execution_token)
            return dict(status='Stopped'), None
    token = rotate(s,task)
    return dict(status=batch.phase), token if batch.phase in ('Cleanup','Running') else None

