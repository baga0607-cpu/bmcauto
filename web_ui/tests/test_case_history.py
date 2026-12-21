import unittest

import test_single_case_repository as fixtures
from case_history import bootstrap
from models import CaseHistoryEntry


class CaseHistoryTest(unittest.TestCase):
    setUp = fixtures.SingleCaseRepositoryTest.setUp
    add_case = fixtures.SingleCaseRepositoryTest.add_case

    def candidate(self, base, stamp, summary):
        fields = dict(modify_from=base, modified_at=stamp, change_summary=summary)
        return fixtures.SOURCE.replace("'name':", repr(fields)[1:-1] + ", 'name':")

    def test_rf005_adoption_preserves_each_plans_expected_version(self):
        base = "2026-11-24T12:00:00+08:00"
        latest = "2026-12-04T12:00:00+08:00"
        original = (
            "TEST_CASE = {'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name': 'RF-01-005 Redfish Protocol Version', "
            f"'modified_at': '{base}', "
            "'parameters': {'expected_redfish_version': {'type': 'string', 'default': ''}}}\n"
            "def run(ctx): pass\n"
        )
        collection = "/api/repository/testcases"
        self.repository = self.client.post(collection, json={"source": original}).json
        url = collection + "/" + self.repository["id"]
        cases = {}
        for plan, expected in [("a", "1.16.0"), ("b", "")]:
            case = self.add_case(plan)
            case_url = f"/api/plans/{plan}/testcases/{case['id']}"
            cases[plan] = (case_url, expected)
            response = self.client.put(case_url + "/definition", json={
                "settings_revision": 0, "settings": {"expected_redfish_version": expected}})
            self.assertEqual(response.status_code, 200, response.json)
        updated = original.replace("'modified_at':", f"'modified_at': '{latest}', "
                                   "'change_summary': ['Update the version check'], 'modify_from':")
        replaced = self.client.put(url, json={"source": updated, "previous_modified_at": self.repository["modified_at"]})
        self.assertEqual(replaced.status_code, 200, replaced.json)
        for plan, (case_url, expected) in cases.items():
            self.assertEqual(self.client.get(case_url + "/definition").json["settings"], {"expected_redfish_version": expected})
            check = self.client.get(f"/api/plans/{plan}/case-versions").json[0]
            adopted = self.client.post(case_url + "/repository-update", json=dict(check, confirm=True))
            self.assertEqual(adopted.status_code, 200, adopted.json)
            self.assertEqual(self.client.get(case_url + "/definition").json["settings"],
                             {"expected_redfish_version": expected})

    def test_plan_log_links_keep_the_revision_used_by_each_operation(self):
        first = '2026-11-24T12:00:00+08:00'
        self.repository = self.client.post('/api/repository/testcases', json={
            'source': self.candidate(None, first, [])}).json
        tc = self.add_case()
        plan_url = '/api/plans/a'
        case_url = plan_url + '/testcases/' + tc['id']
        source_id = self.repository['id']
        source_url = '/api/repository/testcases/' + source_id
        original = dict(repository_id=source_id, through=self.repository['modified_at'])
        renamed = self.client.post(case_url + '/configuration', json=dict(
            settings_revision=tc['settings_revision'], case_note='Nightly'))
        self.assertEqual(renamed.status_code, 200, renamed.json)
        source = self.candidate(first, '2026-11-25T12:00:00+08:00', ['Updated'])
        replaced = self.client.put(source_url, json=dict(source=source, previous_modified_at=original['through']))
        self.assertEqual(replaced.status_code, 200, replaced.json)
        adopted = dict(repository_id=source_id, through=replaced.json['modified_at'])
        check = self.client.get(plan_url + '/case-versions').json[0]
        updated = self.client.post(case_url + '/repository-update', json=dict(check, confirm=True))
        self.assertEqual(updated.status_code, 200, updated.json)
        removed = self.client.post(plan_url + '/items/remove', json=dict(
            case_ids=[tc['id']], confirm=True, keep_cases=True, reason='Retired'))
        self.assertEqual(removed.status_code, 200, removed.json)
        self.assertEqual(self.client.delete(source_url, json=dict(confirm=True, reason='Retired')).status_code, 200)
        fresh = self.client.post('/api/repository/testcases', json={'source': self.candidate(None, first, [])}).json
        self.assertNotEqual(fresh['id'], source_id)

        deleted, updated, renamed, imported = self.client.get(plan_url + '/history').json
        for entry, reference in [(deleted, adopted), (updated, adopted), (renamed, original), (imported, original)]:
            cases = [change for change in entry['changes'] if change['kind'] == 'Test Case']
            self.assertTrue(cases)
            for change in cases:
                self.assertEqual(change.get('case_history'), reference, change)
        for reference, count in [(original, 1), (adopted, 2)]:
            response = self.client.get(source_url + '/history', query_string={'through': reference['through']})
            self.assertEqual(len(response.json), count)

    def test_history_survives_delete_and_same_name_reimport(self):
        first, second, third = [f'2026-11-{day}T12:00:00+08:00' for day in (20, 23, 25)]
        collection = '/api/repository/testcases'
        self.repository = self.client.post(collection, json={'source': self.candidate(None, first, [])}).get_json()
        url = collection + '/' + self.repository['id']
        tc = self.add_case()
        stamp = self.repository['modified_at']
        for base, authored, note in [(first, second, 'Correct steps'), (second, third, 'Correct judgement')]:
            payload = dict(source=self.candidate(base, authored, [note]), previous_modified_at=stamp)
            preview = self.client.post(url + '/replacement-preview', json=payload)
            self.assertIn(note, preview.get_json()['diff'])
            response = self.client.put(url, json=payload)
            self.assertEqual(response.status_code, 200, response.json)
            stamp = response.json['modified_at']
        check = self.client.get('/api/plans/a/case-versions').json[0]
        self.assertTrue(check['history_complete'])
        self.assertEqual(check['pending_count'], 2)
        for base, summary, expected in [(first, ['Wrong base'], 409), (third, [], 400), (third, [' '], 400)]:
            result = self.client.put(url, json=dict(source=self.candidate(base, '2026-12-01T00:00:00Z', summary),
                                                    previous_modified_at=stamp))
            self.assertEqual(result.status_code, expected)
        self.assertEqual(len(self.client.get(url + '/history').json), 3)
        through_second = self.client.get(url + '/history', query_string={'through': second}).json
        self.assertEqual([r['summary'] for r in through_second], [[], ['Correct steps']])
        self.assertEqual(self.client.get(url + '/history', query_string={'through': ''}).json, [])
        self.assertEqual(self.client.delete(url, json={'confirm': True}).status_code, 400)
        self.assertEqual(self.client.delete(url, json={'confirm': True, 'reason': 'Retired'}).status_code, 200)
        self.assertEqual(self.client.get(url + '/history', query_string={'through': second}).json, through_second)
        fresh = self.client.post(collection, json={'source': self.candidate(None, first, [])}).json
        self.assertNotEqual(fresh['id'], self.repository['id'])
        self.assertEqual(self.client.get('/api/plans/a/case-versions').json[0]['status'], 'Source deleted')
        history = self.client.get('/api/plans/a/testcases/'+tc['id']+'/history').json
        self.assertEqual(history['adopted'], self.repository['modified_at'])
        self.assertEqual(history['entries'][-1]['deletion_reason'], 'Retired')
        self.assertIn('Correct judgement', history['diff'])
        directory = self.client.get('/api/repository/case-histories').json
        self.assertTrue(next(row for row in directory if row['id']==self.repository['id'])['deleted'])

    def test_undated_baseline_bootstrap_and_first_replace(self):
        identity = self.repository['id']
        with self.Session() as session:
            session.query(CaseHistoryEntry).delete()
            session.commit()
        bootstrap(self.engine)
        bootstrap(self.engine)
        self.add_case()
        url = '/api/repository/testcases/' + identity
        self.assertEqual([r['kind'] for r in self.client.get(url + '/history').json], ['baseline'])
        source = self.candidate(None, '2026-11-25T16:40:00+08:00', ['First dated revision'])
        self.assertEqual(self.client.put(url, json=dict(source=source, previous_modified_at=None)).status_code, 200)
        self.assertIsNone(self.client.get(url + '/history').json[-1]['modify_from'])
        self.assertEqual([r['kind'] for r in self.client.get(url + '/history?through=').json], ['baseline'])
        changes = self.client.get('/api/plans/a/history').json[0]['changes']
        self.assertEqual([change['case_history'] for change in changes if change['kind'] == 'Test Case'],
                         [dict(repository_id=identity, through='')])
