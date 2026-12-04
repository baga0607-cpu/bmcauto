import unittest

import test_single_case_repository as fixtures


class PlanCaseNoteTest(unittest.TestCase):
    setUp = fixtures.SingleCaseRepositoryTest.setUp
    add_case = fixtures.SingleCaseRepositoryTest.add_case
    definition = fixtures.SingleCaseRepositoryTest.definition
    update = fixtures.SingleCaseRepositoryTest.update

    def configure(self, tc, note, duplicate=False):
        return self.client.post(f"/api/plans/a/testcases/{tc['id']}/configuration", json=dict(
            settings_revision=tc['settings_revision'], case_note=note, duplicate=duplicate))

    def test_copy_configurations_between_plans(self):
        tc = self.add_case()
        self.assertEqual(tc['case_note'], '')
        self.assertEqual(self.update(tc, dict(settings_revision=0, settings={'preset':'/delta', 'expected':204})).status_code, 200)
        tc = self.definition(tc)
        delta = self.configure(tc, ' Delta_AC1000W ').json
        fsp = self.configure(delta, 'FSP_AC1000W', True).json
        self.assertNotEqual(fsp['id'], delta['id'])
        self.assertEqual(fsp['tc_name'], 'Service entry_FSP_AC1000W')
        self.assertEqual(self.configure(delta, 'fsp_ac1000w').status_code, 409)
        self.assertEqual(self.configure(tc, 'stale').status_code, 409)
        self.assertEqual(self.update(fsp, dict(settings_revision=0, settings={'preset':'/fsp','expected':200})).status_code, 200)
        request = dict(source_type='plan',source_plan_id='a',kind='selection',case_ids=[delta['id'],fsp['id']],folder_ids=[])
        response = self.client.post('/api/plans/b/import-cases',json=request)
        self.assertEqual(response.status_code, 201, response.json)
        for copied, original in zip(response.json['added'], [delta,fsp]):
            copied_def = self.definition(copied,'b')
            self.assertEqual(copied_def['settings'], self.definition(original)['settings'])
            for key in ('case_note','modified_at','repository_id','tc_name'):
                self.assertEqual(copied[key],original[key])
        conflicts = self.client.post('/api/plans/b/import-cases',json=request).json['conflicts']
        self.assertEqual([len(item['targets']) for item in conflicts],[1,1])
        blank = self.add_case('b')
        self.assertEqual(blank['case_note'],'')
        self.assertEqual(self.configure(delta,'').json['id'],delta['id'])
        self.assertEqual(self.client.get('/api/plans/a/history').json[0]['operation'],'Configure Test Case')

    def test_result_keeps_original_configuration(self):
        tc = self.configure(self.add_case(),'Delta').json
        fsp = self.configure(tc,'FSP',True).json
        self.client.post('/api/tasks/task1/testcases/import',json={'testcases':[tc['id'],fsp['id']]})
        url = '/api/tasks/task1/testcases/'+tc['id']
        response = self.client.patch(url+'/status',json={'status':'Passed','reason':'Verified'})
        self.assertEqual(response.json['manual_override']['case_note'],'Delta')
        self.assertEqual(self.configure(tc,'Replacement').status_code,200)
        members = {r['id']:r for r in self.client.get('/api/tasks/task1/summary').json['testcases']}
        self.assertTrue(members[tc['id']]['needs_retest'])
        self.assertFalse(members[fsp['id']]['needs_retest'])
        self.assertEqual(members[fsp['id']]['status'],'TBD')
        html=self.client.get(url+'/report-preview').json['html']
        self.assertIn('Service entry_Delta', html)
        self.assertNotIn('Service entry_Replacement', html)

    def test_update_preserves_note_and_other_configuration_version(self):
        first = '2026-11-20T00:00:00Z'
        latest = '2026-11-25T00:00:00Z'
        source = fixtures.SOURCE.replace("'name':", f"'modified_at':'{first}', 'name':")
        self.repository = self.client.post('/api/repository/testcases',json={'source':source}).json
        delta = self.configure(self.add_case(),'Delta').json
        fsp = self.configure(delta,'FSP',True).json
        newer = source.replace(first,latest).replace("'name':",f"'modify_from':'{first}','change_summary':['Revised check'],'name':")
        newer = newer.replace('Service entry', 'Renamed entry')
        url = '/api/repository/testcases/'+self.repository['id']
        self.assertEqual(self.client.put(url,json=dict(source=newer,previous_modified_at=delta['modified_at'])).status_code,200)
        checks = self.client.get('/api/plans/a/case-versions').json
        self.assertEqual({r['name'] for r in checks},{delta['tc_name'],fsp['tc_name']})
        check = next(r for r in checks if r['id']==delta['id'])
        conflict = self.configure(self.add_case(), 'DELTA').json
        blocked = self.client.post('/api/plans/a/testcases/'+delta['id']+'/repository-update',json=dict(check,confirm=True))
        self.assertEqual(blocked.status_code,409,blocked.json)
        self.assertEqual(self.definition(delta)['source'],source)
        self.assertEqual(self.definition(delta)['tc_name'],'Service entry_Delta')
        self.assertEqual(self.configure(conflict, 'Other').status_code,200)
        result = self.client.post('/api/plans/a/testcases/'+delta['id']+'/repository-update',json=dict(check,confirm=True))
        self.assertEqual(result.status_code,200,result.json)
        self.assertEqual(self.definition(delta)['tc_name'],'Renamed entry_Delta')
        self.assertEqual(self.definition(fsp)['tc_name'],'Service entry_FSP')
        self.assertEqual(self.definition(delta)['case_note'],'Delta')
        self.assertEqual(self.definition(fsp)['modified_at'],fsp['modified_at'])
        self.assertNotEqual(self.definition(delta)['modified_at'],fsp['modified_at'])

    def test_repair_display_name_at_already_adopted_version(self):
        source = fixtures.SOURCE.replace("'name':", "'modified_at':'2026-11-25T00:00:00Z', 'name':")
        self.repository = self.client.post('/api/repository/testcases',json={'source':source}).json
        tc = self.configure(self.add_case(),'Nightly').json
        stale = self.client.patch('/api/testcases/'+tc['id'],json={'display_name':'Earlier name'})
        self.assertEqual(stale.status_code,200)
        self.assertEqual(self.update(tc,dict(settings_revision=tc['settings_revision'],
            settings={'preset':'/custom','expected':204})).status_code,200)
        before = self.definition(tc)
        check = self.client.get('/api/plans/a/case-versions').json[0]
        self.assertEqual(check['status'],'Repository name update available')
        url = '/api/plans/a/testcases/'+tc['id']+'/repository-update'
        response = self.client.post(url,json=dict(check,confirm=True))
        self.assertEqual(response.status_code,200,response.json)
        after = self.definition(tc)
        self.assertEqual(after['tc_name'],'Service entry_Nightly')
        for key in ('source','modified_at','settings','case_note','repository_id'):
            self.assertEqual(after[key],before[key])
        self.assertEqual(self.client.get('/api/plans/a/case-versions').json[0]['status'],'Up to date')
        self.assertEqual(self.client.post(url,json=dict(check,confirm=True)).status_code,409)

    def test_automatic_evidence_survives_note_edit(self):
        tc = self.configure(self.add_case(),'Before').json
        self.client.post('/api/tasks/task1/testcases/import',json={'testcases':[tc['id']]})
        run = '/api/tasks/task1/execution'
        token = self.client.post(run+'/start',json={'testcase_ids':[tc['id']]}).json['execution_token']
        self.assertEqual(self.configure(tc,'During').status_code,409)
        response = self.client.post(run+'/result',json=dict(id=tc['id'], execution_token=token,
            status='Passed',result={'status':'Passed'},log_text='Saved evidence'))
        self.assertEqual(response.status_code,200,response.json)
        self.assertEqual(self.client.post(run+'/finish',json={'execution_token':token}).status_code,200)
        self.assertEqual(self.configure(tc,'After').status_code,200)
        url='/api/tasks/task1/testcases/'+tc['id']
        result=self.client.get(url+'/logs').json
        self.assertEqual(result['tc_name'],'Service entry_After')
        self.assertEqual(result['result']['case_note'],'Before')
        self.assertEqual(self.client.get(url+'/logs?text_only=1').json['case_name'],'Service entry_Before')
        self.assertIn('Service entry_Before',self.client.get(url+'/report-preview').json['html'])
