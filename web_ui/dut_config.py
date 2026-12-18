"""Device Under Test (DUT) configuration and append-only history for one Task."""
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

import task_environment
import dut_inventory
from models import DutCapture, Task
from plan_state import StateError, require, begin_write, unlocked


def targets(settings):
    result = {}
    if settings['host']:
        result['BMC'] = urlsplit(settings['host']).netloc
    if settings['dut_os_host_ip'].strip():
        result['DUT OS'] = settings['dut_os_host_ip'].strip()
        result['SSH port'] = settings['dut_os_ssh_port']
    return result


def read_or_capture(session, task_id, method, capture_id, data):
    task = require(session, Task, task_id)
    records = session.query(DutCapture).filter_by(task_id=task_id).order_by(DutCapture.id.desc())
    previous = records.with_entities(DutCapture.id).first()
    latest = previous[0] if previous else None
    if method == 'POST':
        unlocked(session, task.plan_id)
        if set(data) != {'latest'}:
            raise StateError('Only the last capture ID is accepted.')
        if data['latest'] != latest:
            raise StateError('DUT Config changed. Reload the latest capture.', 409)
        connection = task.environment_config
        settings = task_environment.normalize(connection)
        # Release the request's BEGIN IMMEDIATE before waiting on equipment.
        session.rollback()
        try:
            result = dut_inventory.collect(settings)
        except dut_inventory.InventoryError as exc:
            raise StateError(str(exc), 422) from None
        except Exception:
            # Transport exceptions may include device output and credentials.
            raise StateError('Could not read the DUT. Check Connection and retry.', 502) from None

        begin_write(session)
        task = require(session, Task, task_id)
        unlocked(session, task.plan_id)
        if connection != task.environment_config or previous != records.with_entities(DutCapture.id).first():
            raise StateError('Connection or DUT Config changed during collection. Reload and retry.', 409)
        current = DutCapture(task_id=task_id, targets=targets(settings), inventory=result,
                             captured_at=datetime.now(timezone(timedelta(hours=8))).isoformat(timespec='seconds'))
        session.add(current)
        try:
            session.flush()
        except Exception:
            session.rollback()
            raise StateError('Unable to save this DUT Config.', 500) from None
        latest = current.id
    else:
        current = records.filter(DutCapture.id == capture_id).first() if capture_id else records.first()
        if capture_id and not current:
            raise StateError('Capture not found for this Task.', 404)

    history = records.with_entities(DutCapture.id, DutCapture.captured_at).all()
    response = dict(latest=latest, history=[dict(id=i, captured_at=ts) for i, ts in history],
                    active=session.query(Task).filter_by(plan_id=task.plan_id, execution_active=True).first() is not None,
                    capture=None)
    if current:
        response['capture'] = dict(id=current.id, captured_at=current.captured_at,
                                   targets=current.targets, **current.inventory)
    if method == 'POST':
        session.commit()
    return response
