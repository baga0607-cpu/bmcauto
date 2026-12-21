import unittest
import test_single_case_repository as fixtures
import app as api
from unittest.mock import patch

class AutomationLabelsTest(unittest.TestCase):
 setUp=fixtures.SingleCaseRepositoryTest.setUp
 add_case=fixtures.SingleCaseRepositoryTest.add_case
 definition=fixtures.SingleCaseRepositoryTest.definition

 def source(self,mode):
  return "TEST_CASE="+repr({'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name':'Classified '+mode,'automation':mode,'parameters':{}})+"\ndef run(ctx): pass\n"

 def test_declared_types_and_legacy_are_read_without_execution(self):
  self.assertEqual(api.sc.metadata(fixtures.SOURCE)['automation'],'unclassified')
  for mode in ['automatic','semi_automatic','manual']:
   result=self.client.post('/api/repository/testcases',json={'source':self.source(mode)})
   self.assertEqual(result.status_code,201)
   data=self.client.get('/api/repository/testcases/'+result.get_json()['id']).get_json()
   self.assertEqual(data['metadata']['automation'],mode)
  for value in ['invalid','unclassified',None,True]:
   source="TEST_CASE="+repr({'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name':'Invalid','automation':value,'parameters':{}})+"\ndef run(ctx): pass\n"
   self.assertEqual(self.client.post('/api/repository/testcases',json={'source':source}).status_code,400)

 def test_plan_and_task_preserve_declaration_after_repository_removal(self):
  for mode in ['automatic','semi_automatic','manual']:
   repo=self.client.post('/api/repository/testcases',json={'source':self.source(mode)}).get_json()
   tc=self.client.post('/api/plans/a/repository/testcases',json={'repository_id':repo['id']}).get_json()
   self.client.post('/api/tasks/task1/testcases/import',json={'testcases':[tc['id']]})
   self.assertEqual(self.definition(tc)['metadata']['automation'],mode)
   case=self.client.get('/api/tasks/task1/summary').get_json()['testcases'][0]
   self.assertEqual(case['automation'],mode)
   self.assertEqual(self.client.delete('/api/repository/testcases/'+repo['id'],json={'confirm':True,'reason':'Retired'}).status_code,200)
   case=self.client.get('/api/tasks/task1/summary').get_json()['testcases'][0]
   self.assertEqual(case['automation'],mode)
   plan=self.client.get('/api/projects').get_json()['projects'][0]['plans'][0]
   self.assertEqual(next(c for c in plan['testcases'] if c['id']==tc['id'])['automation'],mode)

 def test_no_plan_switch_and_no_runtime_behavior_inference(self):
  tc=self.add_case();before=self.definition(tc)
  source=fixtures.SOURCE.replace("'name': 'Service entry'","'automation':'automatic', 'name': 'Service entry'")
  response=self.client.put('/api/plans/a/testcases/'+tc['id']+'/definition',json={'source':source,'settings':before['settings'],'settings_revision':before['settings_revision']})
  self.assertEqual(response.status_code,400)
  self.assertEqual(self.definition(tc),before)
  with patch('builtins.input',side_effect=AssertionError('must not execute')):
   source=self.source('automatic')+"\ninput('No scanning or execution during import')\n"
   self.assertEqual(api.sc.metadata(source)['automation'],'automatic')

 def test_distinct_cases_can_share_an_authored_timestamp(self):
  stamp = "'modified_at': '2026-01-01T00:00:00Z', 'name':"
  responses = [self.client.post('/api/repository/testcases',json={
      'source': self.source(kind).replace("'name':", stamp)})
      for kind in ('automatic','semi_automatic')]
  self.assertEqual([r.status_code for r in responses], [201,201])
  first, second = [r.get_json() for r in responses]
  self.assertNotEqual(first['id'], second['id'])
  self.assertEqual(first['modified_at'], second['modified_at'])
