"""Consistent pre-restart backup and read-only post-restart evidence verification."""
from contextlib import closing
import hashlib
import json
from pathlib import Path
import sqlite3
import sys


def table_fingerprint(conn, table, columns='*'):
    quoted = '"' + table.replace('"', '""') + '"'
    rows = sorted(repr(row) for row in conn.execute(f'SELECT {columns} FROM {quoted}'))
    return {'count': len(rows), 'sha256': hashlib.sha256('\n'.join(rows).encode()).hexdigest()}


def fingerprint(conn):
    result = {}
    for (table,) in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
        result[table] = table_fingerprint(conn, table)
    return result


def verify_upgrade(backup, conn, before, current):
    # This phase ends before Repository replacements or Plan updates start.
    expected = {
        'resource_locks': ['run_id', 'task_id', 'live_task_id', 'owner', 'state', 'resources',
                           'stack', 'pending_result', 'intervention', 'orphan', 'challenge', 'created'],
        'safety_events': ['id', 'run_id', 'created', 'payload'],
    }
    def schema(db):
        return dict(db.execute("SELECT name, sql FROM sqlite_master WHERE type='table'"))

    old, new = schema(backup), schema(conn)
    if before != fingerprint(backup) or set(new) - set(old) != set(expected):
        raise SystemExit('Upgrade must start from the matching pre-safety backup.')
    ddl = old['task_testcases']
    if ddl.count("'C-PASS'") != 1 or "'Error'" in ddl:
        raise SystemExit('Unexpected source status constraint.')
    old['task_testcases'] = ddl.replace("'C-PASS'", "'C-PASS','Error'")
    if any(new.get(key) != value for key, value in old.items()):
        raise SystemExit('Unexpected schema change during upgrade.')
    for table, columns in expected.items():
        actual = [r[1] for r in conn.execute(f'PRAGMA table_info({table})')]
        if actual != columns or current[table]['count']:
            raise SystemExit(f'Expected an empty {table} with the new safety schema.')
    for table, parent, child, key in [('resource_locks', 'tasks', 'live_task_id', 'id'),
                                      ('safety_events', 'resource_locks', 'run_id', 'run_id')]:
        refs = [r[2:5] for r in conn.execute(f'PRAGMA foreign_key_list({table})')]
        if refs != [(parent, child, key)]:
            raise SystemExit(f'Unexpected foreign key on {table}.')
    unique = [row[1] for row in conn.execute('PRAGMA index_list(resource_locks)') if row[2] and not row[4]]
    if not any([r[0] for r in conn.execute('SELECT name FROM pragma_index_info(?)', (idx,))]
               == ['live_task_id'] for idx in unique):
        raise SystemExit('Missing unique live Task lock.')
    return sorted(expected)


def main():
    operation, database, directory = sys.argv[1:]
    target = Path(directory)
    with closing(sqlite3.connect(Path(database).resolve().as_uri() + '?mode=ro', uri=True)) as conn, conn:
        conn.execute('BEGIN')
        active = conn.execute('SELECT count(*) FROM tasks WHERE execution_active=1').fetchone()[0]
        if active:
            raise SystemExit('Active Tasks found; restart/verification cancelled.')
        integrity = conn.execute('PRAGMA integrity_check').fetchone()[0]
        foreign_keys = list(conn.execute('PRAGMA foreign_key_check'))
        if integrity != 'ok' or foreign_keys:
            raise SystemExit('Database integrity checks failed.')
        current = fingerprint(conn)
        if operation == 'before':
            target.mkdir(parents=True, exist_ok=False)
            with closing(sqlite3.connect(target / 'testcase_meta-before.db')) as destination, destination:
                conn.backup(destination)
            (target / 'before-fingerprints.json').write_text(json.dumps(current), encoding='utf-8')
            print(json.dumps({'backup': str(target), 'tables': len(current), 'active_tasks': active}))
        elif operation in ('after', 'after-upgrade'):
            before = json.loads((target / 'before-fingerprints.json').read_text(encoding='utf-8'))
            added = []
            if operation == 'after-upgrade':
                backup_uri = (target / 'testcase_meta-before.db').resolve().as_uri() + '?mode=ro'
                with closing(sqlite3.connect(backup_uri, uri=True)) as backup:
                    added = verify_upgrade(backup, conn, before, current)
            elif current.get('testcases') != before.get('testcases'):
                backup_uri = (target / 'testcase_meta-before.db').resolve().as_uri() + '?mode=ro'
                with closing(sqlite3.connect(backup_uri, uri=True)) as backup:
                    old = [r[1] for r in backup.execute('PRAGMA table_info(testcases)')]
                    new = [r[1] for r in conn.execute('PRAGMA table_info(testcases)')]
                    if 'family_id' in old and new == [name for name in old if name != 'family_id']:
                        columns = ','.join('"' + name.replace('"', '""') + '"' for name in new)
                        before['testcases'] = table_fingerprint(backup, 'testcases', columns)
            changed = [key for key in before.keys() | current.keys() if key not in added and before.get(key) != current.get(key)]
            ddl = conn.execute("SELECT sql FROM sqlite_master WHERE name='task_testcases'").fetchone()[0]
            result = dict(integrity=integrity, foreign_key_errors=len(foreign_keys), changed_tables=sorted(changed), added_empty_tables=added,
                          conditional_pass_schema="'C-PASS'" in ddl, tables=len(current))
            (target / 'after-verification.json').write_text(json.dumps(result), encoding='utf-8')
            print(json.dumps(result))
            if changed:
                raise SystemExit('Stored data changed during restart; inspect the backup and verification report.')
        else:
            raise SystemExit('Operation must be before, after or after-upgrade')


if __name__ == '__main__':
    main()
