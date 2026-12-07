import unittest
from datetime import datetime
from unittest.mock import patch

from sqlalchemy import event

import test_single_case_repository as fixtures
from models import PlanHistory, Task, TaskTestCase


class PlanBatchUpdateTest(unittest.TestCase):
    add_case = fixtures.SingleCaseRepositoryTest.add_case
    definition = fixtures.SingleCaseRepositoryTest.definition
    base = '2026-11-25T00:00:00.000000+00:00'
    new = '2026-12-07T00:00:00.000000+00:00'
    endpoint = '/api/plans/a/repository-updates/'

    def setUp(self):
        fixtures.SingleCaseRepositoryTest.setUp(self)
        self.copies = []
        for name in ('Audit Alpha', 'Audit Beta', 'Audit Gamma'):
            source = fixtures.SOURCE.replace("'name': 'Service entry'", f"'modified_at': '{self.base}', 'name': '{name}'")
            self.repository = self.client.post('/api/repository/testcases', json={'source': source}).json
            self.copies.append(self.add_case())
            update = source.replace(f"'modified_at': '{self.base}'", f"'modified_at': '{self.new}', "
                                    f"'modify_from': '{self.base}', 'change_summary': ['Revised {name}']")
            replaced = self.client.put('/api/repository/testcases/' + self.repository['id'],
                                       json={'source': update, 'previous_modified_at': self.base})
            self.assertEqual(replaced.status_code, 200, replaced.json)
        self.checked = self.client.get('/api/plans/a/case-versions').json
        self.assertEqual(len(self.checked), 3)

    def audit(self):
        return self.client.get('/api/plans/a/history').json

    def preview(self, items):
        response = self.client.post(self.endpoint + 'preview', json={'items': items})
        self.assertEqual(response.status_code, 200, response.json)
        return response.json['items']

    def confirm(self, items):
        return self.client.post(self.endpoint + 'confirm', json={'items': items, 'confirm': True},
                                environ_overrides={'REMOTE_USER': 'Demo tester'})

    def test_subset_diff_and_logs_reference_exact_adopted_versions(self):
        first, second, _ = self.copies
        with self.Session() as s:
            s.add(TaskTestCase(task_id='task1', testcase_id=first['id'], status='Passed', selected=True,
                               result_json='{"sample":1}', log_text='stored evidence', executed_at='earlier'))
            s.add(TaskTestCase(task_id='task1', testcase_id=second['id'], status='TBD', selected=False))
            s.commit()
        definition = self.definition(first)
        # The local adaptation predates the incoming Repository revision.
        with patch('single_case.datetime', wraps=datetime) as clock:
            clock.now.return_value = datetime.fromisoformat('2026-11-29T11:00:00+08:00')
            response = self.client.put(f"/api/plans/a/testcases/{first['id']}/definition", json={
                'source': definition['source'] + '\n# local edit\n', 'settings': {'preset': 'custom', 'expected': 201},
                'settings_revision': definition['settings_revision']})
        self.assertEqual(response.status_code, 200, response.json)
        self.checked = self.client.get('/api/plans/a/case-versions').json
        prior = self.audit()
        preview = self.preview(self.checked[:2])
        self.assertEqual(self.audit(), prior)
        self.assertIn('-# local edit', preview[0]['diff'])
        for item in preview:
            self.assertIn('Revised ', item['diff'])
        adopted = self.confirm(preview)
        self.assertEqual(adopted.status_code, 200, adopted.json)
        entries = self.audit()
        self.assertEqual(entries[2:], prior)
        for entry in entries[:2]:
            self.assertEqual(entry['operation'], 'Update Test Case')
            self.assertEqual(entry['operator'], 'Demo tester')
            item, = entry['changed_items']
            check = next(c for c in self.checked[:2] if c['id'] == item['identity'])
            ref = item['case_history']
            self.assertEqual(ref, {'repository_id': check['repository_id'], 'through': self.new})
            timeline = self.client.get('/api/repository/testcases/' + ref['repository_id'] + '/history',
                                       query_string={'through': ref['through']}).json
            self.assertEqual(timeline[-1]['name'], check['name'])
            self.assertEqual(timeline[-1]['modified_at'], self.new)
        self.assertEqual({e['changed_items'][0]['identity'] for e in entries[:2]}, {first['id'], second['id']})
        self.assertEqual([c['status'] for c in self.client.get('/api/plans/a/case-versions').json],
                         ['Up to date', 'Up to date', 'Repository update available'])
        self.assertEqual(self.definition(first)['settings'], {'preset':'custom', 'expected':201})
        with self.Session() as s:
            original = s.query(TaskTestCase).filter_by(task_id='task1', testcase_id=first['id']).one()
            self.assertEqual((original.status, original.log_text, original.result_json, original.selected),
                             ('Passed', 'stored evidence', '{"sample":1}', True))
            self.assertIn('Case Modified', original.retest_reasons)
            untouched = s.query(TaskTestCase).filter_by(task_id='task1', testcase_id=second['id']).one()
            self.assertFalse(untouched.needs_retest)
            self.assertFalse(untouched.selected)
        self.assertEqual(self.confirm(preview).status_code, 409)
        self.assertEqual(self.audit(), entries)

    def test_local_edit_after_preview_rejects_entire_batch(self):
        preview = self.preview(self.checked)
        edited = self.copies[-1]
        old = self.definition(edited)
        response = self.client.put(f"/api/plans/a/testcases/{edited['id']}/definition", json={
            'source': old['source'] + '\n# late edit', 'settings': old['settings'],
            'settings_revision': old['settings_revision']})
        self.assertEqual(response.status_code, 200, response.json)
        before = [self.definition(c) for c in self.copies]
        history = self.audit()
        self.assertEqual(self.confirm(preview).status_code, 409)
        self.assertEqual(self.audit(), history)
        self.assertEqual([self.definition(c) for c in self.copies], before)

    def test_lock_after_preview_preserves_plan_and_history(self):
        preview = self.preview(self.checked)
        history = self.audit()
        with self.Session() as s:
            s.get(Task, 'task1').execution_active = True
            s.commit()
        response = self.confirm(preview)
        self.assertEqual(response.status_code, 409, response.json)
        self.assertIn('locked', response.json['error'])
        self.assertEqual(self.audit(), history)
        self.assertEqual(self.client.get('/api/plans/a/case-versions').json, self.checked)

    def test_replacement_after_preview_requires_another_review(self):
        preview = self.preview(self.checked)
        item = self.checked[1]
        repository_url = '/api/repository/testcases/' + item['repository_id']
        source = self.client.get(repository_url).json['source']
        later = '2026-12-08T00:00:00.000000+00:00'
        source = source.replace(self.new, later).replace(self.base, self.new)
        changed = self.client.put(repository_url, json={'source': source, 'previous_modified_at': self.new})
        self.assertEqual(changed.status_code, 200, changed.json)
        history = self.audit()
        self.assertEqual(self.confirm(preview).status_code, 409)
        self.assertEqual(self.audit(), history)
        self.assertTrue(all(self.definition(case)['modified_at'] == self.base for case in self.copies))

    def test_two_destinations_colliding_in_selection_never_partially_apply(self):
        later = '2026-12-08T00:00:00.000000+00:00'
        for item in self.checked[:2]:
            url = '/api/repository/testcases/' + item['repository_id']
            source = self.client.get(url).json['source']
            source = source.replace(self.new, later).replace(self.base, self.new).replace(item['name'], 'Merged name')
            response = self.client.put(url, json={'source': source, 'previous_modified_at': self.new})
            self.assertEqual(response.status_code, 200, response.json)
        checks = self.client.get('/api/plans/a/case-versions').json
        history = self.audit()
        response = self.client.post(self.endpoint + 'preview', json={'items': checks[:2]})
        self.assertEqual(response.status_code, 409, response.json)
        self.assertEqual(self.audit(), history)
        self.assertEqual(self.client.get('/api/plans/a/case-versions').json, checks)

    def test_audit_failure_rolls_back_all_sources_and_database_updates(self):
        preview = self.preview(self.checked)
        before = [self.definition(c) for c in self.copies]
        history = self.audit()
        def reject_audit(mapper, connection, row):
            raise RuntimeError('simulated audit write failure')
        event.listen(PlanHistory, 'before_insert', reject_audit)
        try:
            response = self.confirm(preview)
        finally:
            event.remove(PlanHistory, 'before_insert', reject_audit)
        self.assertEqual(response.status_code, 500, response.json)
        self.assertEqual(self.audit(), history)
        self.assertEqual([self.definition(c) for c in self.copies], before)
