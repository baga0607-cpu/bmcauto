"""Two real worker processes, disposable DB, simulated Redfish and no DUT traffic."""
import json
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import patch

import test_single_case_repository as fixtures
import app as api
import case_recovery
import execution_batch
import plan_state as ps
from case_process import run_case_worker
from models import TaskTestCase, ExecutionEvent

FAKE = """
from types import SimpleNamespace
class Client:
    def login(self,**kw): pass
    def logout(self): pass
    def get(self,uri,**kw): return SimpleNamespace(status=200,dict={'Name':'fixture'})
    def post(self,uri,**kw): raise TimeoutError()
def redfish_client(**kw): return Client()
"""


class Parallel(unittest.TestCase):
    add_case = fixtures.SingleCaseRepositoryTest.add_case

    def setUp(self):
        fixtures.SingleCaseRepositoryTest.setUp(self)
        real = patch.object(api,'run_case_worker',run_case_worker)
        real.start()
        self.addCleanup(real.stop)
        (self.root/'redfish.py').write_text(FAKE,encoding='utf-8')
        self.ids=[]
        self.addCleanup(self.shutdown)

    def shutdown(self):
        for task in ('task1','task2'):
            current=self.read(task)
            if current.get('execution_active'):
                self.client.post('/api/tasks/'+task+'/execution/stop',json={'execution_token':current['execution_token']})
        for run in list(api.run_sessions.values()):
            if run.get('managed'):
                run['thread'].join(5)
        with self.engine.connect() as s:
            self.assertEqual(s.exec_driver_sql('PRAGMA integrity_check').scalar(),'ok')
            self.assertEqual(s.exec_driver_sql('PRAGMA foreign_key_check').all(),[])

    def read(self,task='task1'):
        return self.client.get('/api/tasks/'+task+'/execution').get_json()

    def wait(self,task,phase):
        until=time.monotonic()+12
        while time.monotonic()<until:
            result=self.client.get('/api/tasks/'+task+'/summary').get_json()
            if result.get('execution_phase')==phase and bool(result['execution_active'])==bool(phase):
                return result
            time.sleep(.08)
        self.fail(str(result)[:1600])

    def create(self,source):
        self.repository=self.client.post('/api/repository/testcases',json={'source':source}).get_json()
        self.ids.append(self.add_case()['id'])
        with self.Session() as s:
            for task in ('task1','task2'):
                ps.replace_scope(s,task,self.ids)
            s.commit()

    def start(self,task='task1'):
        return self.client.post('/api/tasks/'+task+'/execution/start',json={'testcase_ids':self.ids,'managed':True})

    def test_run_is_the_only_entry_point(self):
        valid = fixtures.SOURCE
        for source in (valid.replace('run(ctx)', 'execute(client, context=None)'),
                       valid + '\ndef execute(client, context=None): pass\n',
                       valid.replace('run(ctx)', 'run(ctx, extra)'),
                       valid.replace("'schema_version':1", "'schema_version':2"),
                       valid.replace("'schema_version':1", "'schema_version':True"),
                       valid.replace("'step_number':1", "'step_number':2"),
                       valid.replace("'step_number':1", "'step_number':1,'type':'Action'"),
                       valid.replace("'step_number':1", "'step_number':1,'commands':{'id':{'recovery':'read_only','description':'old'}}"),
                       valid.replace("'schema_version':1,", "")):
            with self.subTest(source=source[-60:]):
                result = self.client.post('/api/repository/testcases', json={'source':source})
                self.assertEqual(result.status_code, 400, result.json)

    def test_parallel_same_plan_wait_snapshot_stop_and_conflicts(self):
        self.create(fixtures.SOURCE.replace('client.get(preset)',"input('Continue?')"))
        self.create(fixtures.SOURCE.replace('Service entry','Second'))
        result=self.start()
        self.assertEqual(result.status_code,200,result.get_json())
        current=self.wait('task1','Waiting')
        self.assertEqual(self.start('task2').status_code,409)
        self.assertEqual(self.client.put('/api/tasks/task2/settings',json={'host':'https://other.invalid'}).status_code,200)
        self.assertEqual(self.client.patch('/api/tasks/task2/selection',json={'changes':{self.ids[0]:True}}).status_code,200)
        self.assertEqual(self.start('task2').status_code,200)
        self.wait('task2','Waiting')
        result=self.client.put('/api/plans/a/testcases/'+self.ids[1]+'/definition',
                               json=dict(settings_revision=0,settings={'preset':'/','expected':999}))
        self.assertEqual(result.status_code,200,result.json)
        token=self.read('task2')['execution_token']
        self.assertEqual(self.client.post('/api/tasks/task2/execution/stop',json={'execution_token':token}).status_code,200)
        self.wait('task2',None)
        sid=self.read()['session_id']
        payload=dict(session_id=sid,prompt_id=current['prompt_id'],value='ok')
        self.assertEqual(self.client.post('/api/input',json=payload).status_code,200)
        self.assertEqual(self.client.post('/api/input',json=payload).status_code,409)
        final=self.wait('task1',None)
        self.assertEqual([c['status'] for c in final['testcases']],['Passed','Passed'])
        self.assertTrue(next(c for c in final['testcases'] if c['id']==self.ids[1])['needs_retest'])

    def test_durable_recovery_after_ambiguous_write(self):
        self.create("""TEST_CASE={'schema_version':1,'name':'Probe','test_method':[
            {'step_number':1,'step':'Check device','checkpoints':{'read':{'expected':'Available'}}},
            {'step_number':2,'step':'Write','commands':{'write':{'recovery':'manual_required'}}}]}
def run(ctx):
    with ctx.step(1) as step:
        step.checkpoint('read','PASS',actual='available')
    with ctx.step(2) as step:
        step.redfish.post('/redfish/v1/test',command_id='write')
""")
        self.assertEqual(self.start().status_code,200)
        first=self.wait('task1','Interrupted')
        self.assertIn('unknown',first['interruption'])
        ps.migrate_current_state(self.engine,self.root/'upgrade.log')
        self.assertEqual(self.start('task2').status_code,409)
        self.assertEqual(self.client.put('/api/tasks/task1/settings',json={'host':'changed.invalid'}).status_code,409)
        settings=self.client.get('/api/tasks/task1/settings').get_json()
        settings['password']='rotated'
        self.assertEqual(self.client.put('/api/tasks/task1/settings',json=settings).status_code,200)
        url='/api/tasks/task1/execution/resume'
        token=self.read()['execution_token']
        self.assertEqual(self.client.post(url,json=dict(action='restart',execution_token=token)).status_code,409)
        self.assertEqual(self.client.post(url,json=dict(action='checkpoint',execution_token=token)).status_code,200)
        again=self.wait('task1','Interrupted')
        self.assertIn('not resent',again['interruption'])
        self.assertEqual(self.client.post(url,json=dict(action='skip',execution_token=token)).status_code,409)
        with self.Session() as s:
            events=[e.payload for e in s.query(ExecutionEvent)]
            self.assertEqual(sum(e.get('stage')=='dispatching' for e in events),1)
            self.assertEqual(sum(e['type']=='checkpoint' for e in events),1)
        # A fresh token must not let Skip or Stop discard an unresolved write.
        self.assertEqual(self.client.post(url,json=dict(action='skip',execution_token=self.read()['execution_token'])).status_code,409)
        self.assertEqual(self.client.post('/api/tasks/task1/execution/stop',
            json=dict(execution_token=self.read()['execution_token'])).status_code,200)
        stopped=self.wait('task1','Interrupted')
        self.assertEqual(self.start('task2').status_code,409)
        self.assertEqual(self.client.post(url,json=dict(action='checkpoint',
            execution_token=self.read()['execution_token'])).status_code,409)

    def test_atomic_start_and_reboot_while_running(self):
        self.create(fixtures.SOURCE)
        def submit(task):
            return api.app.test_client().post('/api/tasks/'+task+'/execution/start',
                       json=dict(managed=True,testcase_ids=self.ids)).status_code
        with patch.object(execution_batch,'dispatch'), ThreadPoolExecutor(2) as pool:
            replies=list(pool.map(submit,['task1','task2']))
            self.assertEqual(sorted(replies),[200,409])
            owner=['task1','task2'][replies.index(200)]
            peer='task2' if owner=='task1' else 'task1'
            old=self.read(owner)['execution_token']
            ps.migrate_current_state(self.engine,self.root/'restarted.log')
            self.wait(owner,'Interrupted')
            token=self.read(owner)['execution_token']
            self.assertNotEqual(token,old)
            self.assertEqual(submit(peer),409)
            url='/api/tasks/'+owner+'/execution/'
            for action in ('result','finish'):
                self.assertEqual(self.client.post(url+action,json=dict(execution_token=token)).status_code,409)
            self.assertEqual(self.client.post(url+'stop',json=dict(execution_token=old)).status_code,409)
            self.assertEqual(self.client.post(url+'stop',json=dict(execution_token=token)).status_code,200)
            self.assertEqual(submit(peer),200)

    def test_collision_types(self):
        self.create(fixtures.SOURCE)
        def configure(task,**values):
            self.assertEqual(self.client.put('/api/tasks/'+task+'/settings',json=values).status_code,200)
        configure('task1',lan_ports=[dict(ip='192.0.2.1'),dict(ip='192.0.2.2')],
                  cs_host='rack.example',dut_connect_cmd='telnet 0 9001',dut_os_host_ip='2001:db8::1')
        with patch.object(execution_batch,'dispatch'):
            self.assertEqual(self.start().status_code,200)
            for kind,values in [('BMC LAN',dict(host='https://192.0.2.2:8443/')),
                                ('DUT OS',dict(dut_os_host_ip='2001:db8:0::1')),
                                ('Console',dict(cs_host='RACK.EXAMPLE',cs_port=2222,dut_connect_cmd='telnet localhost 9001'))]:
                configure('task2',**dict({'host':'https://other.invalid'},**values))
                res=self.start('task2')
                self.assertEqual(res.status_code,409,res.json)
                self.assertEqual(res.json['conflicts'][0]['resource'],kind)
            configure('task2',host='https://other.invalid',cs_host='rack.example',dut_connect_cmd='telnet 0 9002')
            self.assertEqual(self.start('task2').status_code,200)

    def test_retry_rechecks_auth_and_preserves_dynamic_list(self):
        self.create("""TEST_CASE={'schema_version':1,'name':'Dynamic','test_method':[{'step_number':1,'step':'Inventory'}]}
def run(ctx):
    with ctx.step(1) as step:
        members = step.redfish.get('/redfish/v1/list',refresh=True).dict['Members']
        for key, target, present in step.targets('members', [(m,'OK') for m in members]):
            if not step.done(key):
                if present:
                    step.redfish.get('/redfish/v1/'+target)
                else:
                    assert target=='B'
                step.checkpoint(key,'PASS',actual=target)
""")
        fake=FAKE.replace('def get(self,uri,**kw): return',"""def get(self,uri,**kw):
        if uri.endswith('/B'): raise TimeoutError()
        return""").replace("'Name':'fixture'","'Members':['A','B']")
        fixture=self.root/'redfish.py'
        fixture.write_text(fake,encoding='utf-8')
        self.assertEqual(self.start().status_code,200)
        self.wait('task1','Interrupted')
        def resume():
            res=self.client.post('/api/tasks/task1/execution/resume',
                 json=dict(action='checkpoint',execution_token=self.read()['execution_token']))
            self.assertEqual(res.status_code,200,res.json)
        fixture.write_text(FAKE.replace('**kw): pass','**kw): raise ValueError()'),encoding='utf-8')
        resume()
        self.assertIn('authentication',self.wait('task1','Interrupted')['interruption'])
        fixture.write_text(FAKE.replace("'Name':'fixture'","'Members':['A','C']"),encoding='utf-8')
        resume()
        self.assertEqual(self.wait('task1',None)['testcases'][0]['status'],'Passed')
        with self.Session() as s:
            result=json.loads(s.query(TaskTestCase).filter_by(task_id='task1').one().result_json)
            checks=[e for e in result['recovery'] if e['type']=='checkpoint']
            self.assertEqual([e['result']['actual'] for e in checks],['A','B'])
            self.assertEqual(len(result['report_definition']['test_method'][0]['checkpoints']),2)

    def test_worker_exit_between_observations(self):
        self.create('''TEST_CASE={'schema_version':1,'name':'Recover observations','test_method':[{
            'step_number':1,'step':'Check links','checkpoints':{'link':{'expected':'valid','target_required':True}}}]}
def run(ctx):
    import os
    from pathlib import Path
    step=ctx.step(1)
    step.start()
    check=step.checkpoint('link')
    check.start()
    check.observe('PASS',actual='first',target_id='same')
    marker=Path(__file__).with_suffix('.cut')
    if not marker.exists():
        marker.touch()
        os._exit(7)
    check.observe('FAIL',actual='second',target_id='same',reason='invalid')
    check.finish()
    step.outcome('Success')
    step.finish()
''')
        self.assertEqual(self.start().status_code,200)
        self.wait('task1','Interrupted')
        url='/api/tasks/task1/testcases/'+self.ids[0]+'/logs'
        state=self.client.get(url).get_json()['progress']
        self.assertNotIn('status',state)
        checkpoint=state['steps'][0]['checkpoints']['link']
        self.assertEqual(checkpoint['status'],'Interrupted')
        self.assertIsNone(checkpoint['judgement'])
        reply=self.client.post('/api/tasks/task1/execution/resume',
            json=dict(action='checkpoint',execution_token=self.read()['execution_token']))
        self.assertEqual(reply.status_code,200)
        self.assertEqual(self.wait('task1',None)['testcases'][0]['status'],'Failed')
        data=self.client.get(url).get_json()['result']
        rows=data['steps'][0]['checkpoints']['link']['observations']
        self.assertEqual(rows[0],checkpoint['observations'][0])
        self.assertEqual([r['judgement'] for r in rows],['PASS','FAIL'])
        self.assertEqual(sum(e['type']=='observation' for e in data['recovery']),2)

    def test_explicit_worker_and_sqlite(self):
        self.create('''TEST_CASE={'schema_version':1,'name':'Inspect manually','test_method':[{
            'step_number':1,'step':'Inspect','checkpoints':{'x':{'expected':'ok','target_required':False}}}]}
def run(ctx):
    step=ctx.step(1)
    step.start()
    step.outcome('Success')
    check=step.checkpoint('x')
    check.start()
    check.observe('PASS',actual=None)
    check.finish()
    step.finish()
''')
        (self.root/'redfish.py').write_text('def redfish_client(**kw): raise AssertionError()',encoding='utf-8')
        self.assertEqual(self.start().status_code,200)
        final=self.wait('task1',None)
        self.assertEqual(final['testcases'][0]['status'],'Passed')
        with self.Session() as session:
            row=session.query(TaskTestCase).filter_by(task_id='task1').one()
            data=json.loads(row.result_json)
            self.assertEqual(data['steps'][0]['status'],'Completed')
            self.assertEqual(data['steps'][0]['checkpoints']['x']['observations'][0]['observation_id'],'OBS001')
            from case_events import Journal
            journal=Journal(data['recovery'],None,())
            self.assertEqual(journal.events[-1]['type'],'final')

    def test_sdk_retry_cannot_duplicate_write(self):
        attempts=[]
        transport=SimpleNamespace(request=lambda **kw: attempts.append(kw))
        with case_recovery.single_delivery(SimpleNamespace(_session=transport),'post'):
            transport.request()
            with self.assertRaises(case_recovery.Interrupted):
                transport.request()
        self.assertEqual(attempts,[{'allow_redirects':False}])

    def test_verify_before_retry(self):
        self.create("""TEST_CASE={'schema_version':1,'name':'Verify','test_method':[{
            'step_number':1,'step':'Check property',
            'commands':{'write':{'recovery':'verify_required','verify':'platform.property_value',
                        'verify_uri':'/redfish/v1/object','property':'Name','expected':'after'}},
            'checkpoints':{'value':{'expected':'after'}}}]}
def run(ctx):
    with ctx.step(1) as step:
        result=step.redfish.post('/redfish/v1/test',command_id='write')
        assert result.status is None and result.verification['outcome']=='completed'
        step.checkpoint('value','PASS',actual=result.verification['evidence']['value'])
""")
        self.assertEqual(self.start().status_code,200)
        self.wait('task1','Interrupted')
        (self.root/'redfish.py').write_text(FAKE.replace("'fixture'","'after'"),encoding='utf-8')
        res=self.client.post('/api/tasks/task1/execution/resume',
                        json=dict(action='checkpoint',execution_token=self.read()['execution_token']))
        self.assertEqual(res.status_code,200,res.json)
        self.assertEqual(self.wait('task1',None)['testcases'][0]['status'],'Passed')
        with self.Session() as s:
            evidence=json.loads(s.query(TaskTestCase).filter_by(task_id='task1').one().result_json)['recovery']
            self.assertEqual(sum(e.get('stage')=='dispatching' for e in evidence),1)
            self.assertEqual(sum(e['type']=='verification' for e in evidence),1)
