import unittest
from unittest.mock import patch

import test_single_case_repository as fixtures
import case_history
from plan_state import StateError


CASES = '/api/repository/testcases'
ACTIVITY = '/api/repository/history'
PREVIEW = '/api/repository/replacements/preview'
CONFIRM = '/api/repository/replacements/confirm'
BASE = '2026-12-01T00:00:00.000000+00:00'
NEXT = '2026-12-02T00:00:00.000000+00:00'


class RepositoryBatchReplaceTest(unittest.TestCase):
    def setUp(self):
        fixtures.SingleCaseRepositoryTest.setUp(self)
        self.cases = {}
        for name in ('Alpha', 'Beta'):
            metadata = dict(name=name, modified_at=BASE)
            response = self.client.post(CASES, json={'source': self.source(metadata)})
            self.assertEqual(response.status_code, 201, response.json)
            self.cases[name] = response.json['id']

    @staticmethod
    def source(metadata):
        return f'TEST_CASE = {dict(metadata, schema_version=1, test_method=[dict(step_number=1,step='Probe')])!r}\ndef run(ctx): pass\n'

    def file(self, name, *, version=NEXT):
        candidate = dict(name=name, modify_from=BASE, modified_at=version,
                         change_summary=[f'Update {name}'])
        return dict(filename=f'{name}.py', source=self.source(candidate))

    def history(self, name):
        return self.client.get(f'{CASES}/{self.cases[name]}/history').json

    def preview(self, files, **scope):
        response = self.client.post(PREVIEW, json=dict(files=files, **scope))
        self.assertEqual(response.status_code, 200, response.json)
        return response.json

    def confirmation(self, files, **scope):
        preview = self.preview(files, **scope)
        self.assertTrue(preview['valid'], preview)
        self.assertEqual(len(preview['items']), len(files))
        payload = [dict(file, repository_id=item['repository_id'], previous_modified_at=item['previous_modified_at'])
                   for file, item in zip(files, preview['items'])]
        return dict(files=payload, **scope), preview['items']

    def test_preview_then_confirm_records_one_revision_and_one_activity_entry_per_case(self):
        activity_before = self.client.get(ACTIVITY).json
        files = [self.file('Beta'), self.file('Alpha')]
        payload, items = self.confirmation(files)
        self.assertEqual(activity_before, self.client.get(ACTIVITY).json)
        for item, file in zip(items, files):
            name = item['current_name']
            self.assertEqual(item['filename'], file['filename'])
            self.assertEqual(item['repository_id'], self.cases[name])
            self.assertEqual(item['previous_modified_at'], BASE)
            self.assertEqual(item['metadata']['modified_at'], NEXT)
            self.assertEqual(item['metadata']['modify_from'], BASE)
            self.assertIn(f'Update {name}', item['diff'])
            self.assertEqual(len(self.history(name)), 1)

        response = self.client.post(CONFIRM, json=payload)
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(response.json['count'], 2)
        activity = self.client.get(ACTIVITY).json
        self.assertEqual(activity[2:], activity_before)
        revised = set()
        for entry in activity[:2]:
            self.assertEqual(entry['operation'], 'replace')
            change, = entry['changes']
            self.assertEqual(change['before']['version'], BASE)
            self.assertEqual(change['after']['version'], NEXT)
            summary, = entry['changed_items']
            self.assertEqual(summary['case_history'], dict(repository_id=change['item'], through=NEXT))
            revised.add(change['item'])
        self.assertEqual(revised, set(self.cases.values()))
        for item in items:
            name = item['current_name']
            original, replacement = self.history(name)
            self.assertEqual(original['kind'], 'import')
            self.assertEqual(replacement['kind'], 'replace')
            self.assertEqual(replacement['modified_at'], NEXT)
            self.assertEqual(replacement['summary'], [f'Update {name}'])
            self.assertEqual(replacement['diff'], item['diff'])

        retry = self.client.post(CONFIRM, json=payload)
        self.assertIn(retry.status_code, (400, 409))
        self.assertEqual(self.client.get(ACTIVITY).json, activity)
        self.assertTrue(all(len(self.history(name)) == 2 for name in self.cases))

    def test_stale_last_file_leaves_first_case_and_all_histories_intact(self):
        payload, _ = self.confirmation([self.file('Alpha'), self.file('Beta')])
        url = f"{CASES}/{self.cases['Beta']}"
        later = self.file('Beta', version='2026-12-03T00:00:00.000000+00:00')
        changed = self.client.put(url, json=dict(source=later['source'], previous_modified_at=BASE))
        self.assertEqual(changed.status_code, 200, changed.json)
        activity_before = self.client.get(ACTIVITY).json
        before = {name: self.history(name) for name in self.cases}
        response = self.client.post(CONFIRM, json=payload)
        self.assertIn(response.status_code, (400, 409))
        self.assertEqual(self.client.get(ACTIVITY).json, activity_before)
        self.assertEqual({name: self.history(name) for name in self.cases}, before)
        self.assertEqual(self.client.get(f"{CASES}/{self.cases['Alpha']}").json['modified_at'], BASE)

    def test_failure_recording_second_history_rolls_back_whole_confirmation(self):
        payload, _ = self.confirmation([self.file('Alpha'), self.file('Beta')])
        activity_before = self.client.get(ACTIVITY).json
        capture = case_history.capture

        def capture_first_only(session, row, metadata, kind):
            if row.id == self.cases['Beta']:
                raise StateError('Failed to record second revision', 409)
            capture(session, row, metadata, kind)

        with patch.object(case_history, 'capture', side_effect=capture_first_only):
            self.assertEqual(self.client.post(CONFIRM, json=payload).status_code, 409)
        self.assertEqual(self.client.get(ACTIVITY).json, activity_before)
        for name, identity in self.cases.items():
            self.assertEqual(len(self.history(name)), 1)
            self.assertEqual(self.client.get(f'{CASES}/{identity}').json['modified_at'], BASE)

    def test_invalid_file_and_missing_target_are_reported_next_to_valid_preview(self):
        files = [self.file('Alpha'), self.file('Missing'), dict(filename='invalid.py', source='!')]
        preview = self.preview(files)
        self.assertFalse(preview['valid'])
        self.assertEqual([item['filename'] for item in preview['items']], [file['filename'] for file in files])
        valid, missing, invalid = preview['items']
        self.assertIn('Update Alpha', valid['diff'])
        self.assertTrue(missing['error'])
        self.assertTrue(invalid['error'])

    def test_duplicate_and_ambiguous_targets_require_resolution(self):
        file = self.file('Alpha')
        repeated = self.preview([file, dict(file, filename='another.py')])
        self.assertFalse(repeated['valid'])
        self.assertTrue(any(item.get('error') for item in repeated['items']))
        alternate = self.source(dict(name='Alpha', modified_at=BASE, description='Another case'))
        self.assertEqual(self.client.post(CASES, json={'source': alternate}).status_code, 201)
        ambiguous = self.preview([file])
        self.assertFalse(ambiguous['valid'])
        self.assertTrue(ambiguous['items'][0]['error'])
        scoped = self.preview([file], case_ids=[self.cases['Alpha']])
        self.assertTrue(scoped['valid'], scoped)
        self.assertEqual(scoped['items'][0]['repository_id'], self.cases['Alpha'])

    def test_single_selected_case_can_be_renamed_and_retains_its_history(self):
        renamed = dict(self.file('Renamed'), repository_id=self.cases['Alpha'])
        payload, items = self.confirmation([renamed], case_ids=[self.cases['Alpha']])
        self.assertEqual(items[0]['current_name'], 'Alpha')
        self.assertEqual(items[0]['metadata']['name'], 'Renamed')
        self.assertEqual(self.client.post(CONFIRM, json=payload).status_code, 200)
        self.assertEqual([row['name'] for row in self.history('Alpha')], ['Alpha', 'Renamed'])
