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
        url = '/api/repository/testcases/' + identity
        self.assertEqual([r['kind'] for r in self.client.get(url + '/history').json], ['baseline'])
        source = self.candidate(None, '2026-11-25T16:40:00+08:00', ['First dated revision'])
        self.assertEqual(self.client.put(url, json=dict(source=source, previous_modified_at=None)).status_code, 200)
        self.assertIsNone(self.client.get(url + '/history').json[-1]['modify_from'])
        self.assertEqual([r['kind'] for r in self.client.get(url + '/history?through=').json], ['baseline'])
