"""Commit the canonical Cleanup log in SQLite before exposing its final file."""
from datetime import datetime, timezone
import hashlib
from io import StringIO
import json
import logging
import os
from pathlib import Path
import re
import tempfile

from sqlalchemy import event
from case_log import CaseLog
from case_projection import project
from models import TaskTestCase
from taipei_time import format_timestamp


def finalize(data, methods, name):
    result = data['result']
    output = StringIO()
    log = CaseLog(output, lambda _: None)
    log.records = [r for r in result.get('log_records', []) if r['kind'] != 'finish']
    if result.get('steps') and not result.get('method_results'):
        project(result, methods, log)
    for item in reversed(result['cleanup']):
        log._write('cleanup', 'Cleanup '+item['key']+' '+item['state'],
                   [item.get('reason') or ''], key=item['key'], state=item['state'])
    status = {'Passed':'PASS','Failed':'FAIL','TBD':'NR'}.get(data['status'], data['status'])
    reason = result.get('reason') or 'Cleanup completed'
    if any(item['state']=='Waived' for item in result['cleanup']):
        reason = 'Cleanup waived. ' + reason
    log.finish(status, reason, note=result.get('note'))
    result['log_records'] = log.records
    result['log_files'] = {'test': name}
    # Old pending runs and stopped workers can already have a terminal section.
    # Preserve that evidence as a worker status, not a second final verdict.
    prefix = data.get('log_text') or ''
    prefix = re.sub(r'(\n={72}\n)Final result(\nTime: [^\n]+\n-{72}\n)Result: ',
                    r'\1Worker status\2Worker result: ', prefix)
    prefix = prefix.replace('\n=== End of Log ===\n', '\n=== End of worker log ===\n')
    stamp = format_timestamp(datetime.now(timezone.utc))
    data['log_text'] = prefix + output.getvalue() + '\n'+'='*40+f'\n=== End of Log ===\nTime: {stamp}\n'


def destination(folder, name):
    if (not isinstance(name, str) or Path(name).name != name or ':' in name
            or not re.fullmatch(r'[^/\\]+__[0-9a-f]{32}__test\.log', name)):
        raise ValueError('Invalid Cleanup log name')
    return folder / name


def replace(pending, target):
    try:
        os.replace(pending, target)
    except OSError:
        logging.exception('Cleanup log pending. Retry on next startup: %s', target.name)


def stage_file(session, workspace, row, name):
    folder = Path(workspace, 'logs')
    target = destination(folder, name)
    payload = row.log_text.encode('utf-8')
    digest = hashlib.sha256(payload).hexdigest()
    pending = folder / f'.cleanup-{row.id}-{digest}.pending'
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as stream:
        tmp = Path(stream.name)
        try:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        except OSError:
            stream.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, pending)
    finally:
        tmp.unlink(missing_ok=True)
    event.listen(session, 'after_commit', lambda _: replace(pending, target), once=True)
    event.listen(session, 'after_rollback', lambda _: pending.unlink(missing_ok=True), once=True)


def recover(factory, workspace):
    """Only publish a staged file when its exact contents were committed."""
    folder = Path(workspace, 'logs')
    for pending in folder.glob('.cleanup-*.pending'):
        match = re.fullmatch(r'\.cleanup-([0-9a-fA-F-]+)-([a-f0-9]{64})\.pending', pending.name)
        if not match or pending.is_symlink():
            continue
        with factory() as session:
            row = session.get(TaskTestCase, match[1])
            if not row or not row.log_text or hashlib.sha256(row.log_text.encode()).hexdigest()!=match[2]:
                continue
            result = json.loads(row.result_json or '{}')
            if not result.get('resource_run_id') or not result.get('log_files'):
                continue
            target = destination(folder, result['log_files']['test'])
            if pending.read_bytes() == row.log_text.encode():
                replace(pending, target)
