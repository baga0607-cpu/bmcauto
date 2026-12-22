from contextlib import closing
import importlib.util
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('restart_backup', Path(__file__).with_name('restart-backup.py'))
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class BackupTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.db = self.root / 'fixture.db'
        self.target = self.root / 'backup'
        with closing(sqlite3.connect(self.db)) as conn, conn:
            conn.executescript("CREATE TABLE tasks(id TEXT PRIMARY KEY, execution_active INTEGER); INSERT INTO tasks VALUES(1,0);"
                               "CREATE TABLE task_testcases(status TEXT CHECK(status IN ('Failed','Block','CP','C-PASS')),log_text TEXT);"
                               "INSERT INTO task_testcases VALUES('Failed','retained original evidence');")

    def run_backup(self, action):
        with patch('sys.argv', ['restart-backup.py', action, str(self.db), str(self.target)]):
            backup.main()

    def test_snapshot_and_verification_preserve_data(self):
        self.run_backup('before'); self.run_backup('after')
        with closing(sqlite3.connect(self.target / 'testcase_meta-before.db')) as conn, conn:
            self.assertEqual(conn.execute('SELECT * FROM task_testcases').fetchone(), ('Failed','retained original evidence'))
        result = json.loads((self.target / 'after-verification.json').read_text())
        self.assertEqual(result['changed_tables'], [])
        self.assertTrue(result['conditional_pass_schema'])
        with self.assertRaises(FileExistsError): self.run_backup('before')

    def test_active_execution_blocks_backup(self):
        with closing(sqlite3.connect(self.db)) as conn, conn: conn.execute('UPDATE tasks SET execution_active=1')
        with self.assertRaises(SystemExit): self.run_backup('before')
        self.assertFalse(self.target.exists())

    def test_changed_evidence_is_detected(self):
        self.run_backup('before')
        with closing(sqlite3.connect(self.db)) as conn, conn: conn.execute("UPDATE task_testcases SET status='CP'")
        with self.assertRaises(SystemExit): self.run_backup('after')


    def upgrade(self):
        with closing(sqlite3.connect(self.db)) as conn, conn:
            conn.executescript('''
                ALTER TABLE task_testcases RENAME TO old_results;
                CREATE TABLE task_testcases(status TEXT CHECK(status IN ('Failed','Block','CP','C-PASS','Error')),log_text TEXT);
                INSERT INTO task_testcases SELECT * FROM old_results;
                DROP TABLE old_results;
                CREATE TABLE resource_locks(run_id TEXT PRIMARY KEY, task_id TEXT, live_task_id TEXT UNIQUE,
                    owner TEXT, state TEXT, resources JSON, stack JSON, pending_result JSON, intervention BOOLEAN,
                    orphan BOOLEAN, challenge JSON, created TEXT, FOREIGN KEY(live_task_id) REFERENCES tasks(id) ON DELETE RESTRICT);
                CREATE TABLE safety_events(id INTEGER PRIMARY KEY, run_id TEXT REFERENCES resource_locks(run_id), created TEXT, payload JSON);
            ''')

    def test_upgrade_requires_explicit_mode_and_preserves_evidence(self):
        self.run_backup('before')
        self.upgrade()
        with self.assertRaises(SystemExit):
            self.run_backup('after')
        self.run_backup('after-upgrade')
        result = json.loads((self.target / 'after-verification.json').read_text())
        self.assertEqual(result['added_empty_tables'], ['resource_locks', 'safety_events'])
        self.assertEqual(result['changed_tables'], [])
        with closing(sqlite3.connect(self.db)) as conn, conn:
            conn.execute("UPDATE task_testcases SET log_text='changed'")
        with self.assertRaises(SystemExit):
            self.run_backup('after-upgrade')

    def test_upgrade_rejects_nonempty_or_incomplete_safety_tables(self):
        self.run_backup('before')
        self.upgrade()
        with closing(sqlite3.connect(self.db)) as conn, conn:
            conn.execute("INSERT INTO resource_locks(run_id) VALUES ('unexpected')")
        with self.assertRaises(SystemExit):
            self.run_backup('after-upgrade')
        with closing(sqlite3.connect(self.db)) as conn, conn:
            conn.executescript('DELETE FROM resource_locks; DROP TABLE safety_events;')
        with self.assertRaises(SystemExit):
            self.run_backup('after-upgrade')

    def test_upgrade_rejects_schema_drift(self):
        self.run_backup('before')
        self.upgrade()
        with closing(sqlite3.connect(self.db)) as conn, conn:
            conn.execute('ALTER TABLE tasks RENAME COLUMN id TO other')
        with self.assertRaises(SystemExit):
            self.run_backup('after-upgrade')


if __name__ == '__main__': unittest.main()
