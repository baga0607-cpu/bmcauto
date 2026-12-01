"""Immutable source snapshots keyed by Repository ID and authored modification time."""
import difflib
import json
from datetime import datetime, timezone

from sqlalchemy import text

from models import CaseHistoryEntry
from plan_state import StateError


def now():
    return datetime.now(timezone.utc).isoformat()


def bootstrap(engine):
    with engine.begin() as conn:
        conn.execute(text("""
            INSERT OR IGNORE INTO case_history_entries
                (repository_id, modified_at, name, kind, summary, source, recorded_at)
            SELECT id, coalesce(modified_at,''), name, 'baseline', '[]', source_text, :time
            FROM repository_cases
            WHERE NOT EXISTS (SELECT 1 FROM case_history_entries h WHERE h.repository_id=repository_cases.id)
        """), {'time': now()})


def capture(session, row, meta, kind):
    session.add(CaseHistoryEntry(
        repository_id=row.id, modified_at=row.modified_at or '', modify_from=meta.get('modify_from'),
        name=row.name, kind=kind, summary=json.dumps(meta.get('change_summary', []), ensure_ascii=False),
        source=row.source_text, recorded_at=now()))


def archive(session, identity, stamp, reason):
    if not isinstance(reason, str) or not reason.strip():
        raise StateError('Enter a reason for deleting the Test Case.')
    entry = session.get(CaseHistoryEntry, (identity, stamp or ''))
    if entry is None:
        raise StateError('Case history baseline is missing.', 409)
    entry.deleted_at, entry.deletion_reason = now(), reason.strip()


def diff(before, after):
    return '\n'.join(difflib.unified_diff(before.splitlines(), after.splitlines(),
                                         fromfile='Earlier source', tofile='Later source', lineterm=''))


def entries(session, identity):
    return session.query(CaseHistoryEntry).filter_by(repository_id=identity).order_by(CaseHistoryEntry.modified_at)


def timeline(session, identity, through=None):
    result = []
    previous = None
    revisions = entries(session, identity)
    if through is not None:
        revisions = revisions.filter(CaseHistoryEntry.modified_at <= through)
    for row in revisions:
        result.append(dict(name=row.name, modified_at=row.modified_at or None, modify_from=row.modify_from,
                           recorded_at=row.recorded_at, kind=row.kind, summary=json.loads(row.summary),
                           deleted_at=row.deleted_at, deletion_reason=row.deletion_reason,
                           diff=diff(previous.source, row.source) if previous else None))
        previous = row
    if not result and through is None:
        raise StateError('Case history not found.', 404)
    return result
