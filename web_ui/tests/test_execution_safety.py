"""P4 end-to-end checks with a file-backed fake device and real, isolated workers."""
import json
import os
import time
import unittest
from unittest.mock import patch

import test_parallel_execution as parallel
import execution_batch as batches
import plan_state as ps
from models import ResourceLock, TaskTestCase, Task

SOURCE = """TEST_CASE={'schema_version':1,'name':'Restore fixture','test_method':[
    {'step_number':1,'step':'Change fixture','checkpoints':{'read':{'expected':'ok','target_required':False}}}]}
from pathlib import Path
root = Path(ROOT_PATH)
def probe(io, target):
    return dict(device_id=(root/'serial').read_text(), value=(root/target).read_text())
def restore(io, target, original):
    with (root/'writes').open('a') as file:
        file.write(target)
    if not (root/'broken').exists():
        (root/target).write_text(original)
def run(ctx):
    step = ctx.step(1)
    step.start()
    for key in 'ab':
        ctx.register_cleanup(key, target=key, probe='probe', restore='restore', original='off',
                             changed='on', device_id='DUT-A', manual_check='Read panel LED' if key=='b' else None)
        (root/key).write_text('on')
    cp = step.checkpoint('read')
    cp.start()
    cp.observe('PASS',actual='ok')
    cp.finish()
    # injection
    step.outcome('Success')
    step.finish()
"""


class Safety(unittest.TestCase):
    for name in ('add_case','shutdown','read','wait','create','start'):
        locals()[name] = getattr(parallel.Parallel,name)
    url = '/api/tasks/task1/execution/'

    def setUp(self):
        parallel.Parallel.setUp(self)
        auth = patch.dict(os.environ, BMC_SAFETY_OPERATORS='operator')
        auth.start()
        self.addCleanup(auth.stop)
        (self.root/'serial').write_text('DUT-A')

    def launch(self, code='pass', broken=False, second=False, fail=False):
        if broken:
            (self.root/'broken').touch()
        source = SOURCE.replace('ROOT_PATH',repr(str(self.root))).replace('# injection',code)
        if fail:
            source = source.replace("'PASS',actual='ok'", "'FAIL',actual='bad',reason='wrong value'")
        self.create(source)
        if second:
            self.create(parallel.fixtures.SOURCE.replace('Service entry','Next'))
        response = self.start()
        self.assertEqual(response.status_code,200,response.json)
        return response.json['execution_token']

    def safety(self):
        return self.client.get(self.url+'safety').json

    def action(self, action, actor='operator', **extra):
        data = dict(execution_token=self.read()['execution_token'],run_id=self.safety()['run_id'],
                    action=action, reason='checked fixture', evidence='service ticket 123')
        data.update(extra)
        return self.client.post(self.url+'safety',json=data,environ_overrides={'REMOTE_USER':actor})

    def stop(self):
        return self.client.post(self.url+'stop',json=dict(execution_token=self.read()['execution_token']))

    def statuses(self, result):
        statuses = {c['id']:c['status'] for c in result['testcases']}
        return [statuses[key] for key in self.ids]

    def states(self):
        return [i['state'] for i in self.safety()['cleanup']]

    def assert_final_log(self, status):
        data = self.client.get('/api/tasks/task1/testcases/'+self.ids[0]+'/logs').get_json()
        result = data['result']
        raw = (self.root/'logs'/result['log_files']['test']).read_text(encoding='utf-8')
        self.assertEqual(raw, data['log_text'])
        self.assertEqual(raw.count('\nFinal result\n'), 1)
        self.assertIn('\nResult: '+status+'\n', raw)
        self.assertNotIn('Result: Interrupted\nReason: Awaiting Cleanup', raw)
        self.assertTrue(raw.rstrip().splitlines()[-2].endswith('End of Log ==='))
        self.assertEqual([x['status'] for x in result['log_records'] if x['kind']=='finish'],[status])
        for item in result['cleanup']:
            self.assertIn('Cleanup '+item['key']+' '+item['state'],raw)

    def test_raw_log_matches_published_cleanup(self):
        self.launch()
        self.wait('task1',None)
        self.assert_final_log('PASS')

    def test_recover_committed_log_after_file_busy(self):
        import cleanup_log
        original = os.replace
        def busy(source, dest):
            if str(dest).endswith('__test.log'):
                raise PermissionError('log open')
            original(source,dest)
        with self.assertLogs(level='ERROR'), patch('cleanup_log.os.replace',side_effect=busy):
            self.launch()
            self.wait('task1',None)
        pending = list((self.root/'logs').glob('.cleanup-*.pending'))
        self.assertEqual(len(pending),1)
        cleanup_log.recover(self.Session, self.root)
        self.assertFalse(pending[0].exists())
        cleanup_log.recover(self.Session, self.root)
        self.assert_final_log('PASS')

    def test_automatic_lifo_and_no_fake_steps(self):
        self.launch()
        self.assertEqual(self.wait('task1',None)['testcases'][0]['status'],'Passed')
        self.assertEqual((self.root/'writes').read_text(),'ba')
        self.assertEqual(self.states(),['Completed','Completed'])
        self.assertEqual(self.safety()['state'],'Released')
        with self.Session() as s:
            result=json.loads(s.query(TaskTestCase).filter_by(task_id='task1').one().result_json)
            self.assertEqual(len(result['steps']),1)
            self.assertEqual(result['resource_run_id'],self.safety()['run_id'])

    def test_normal_restore_and_already_original(self):
        self.launch("ctx.restore_cleanup('b'); (root/'a').write_text('off')")
        self.wait('task1',None)
        self.assertEqual((self.root/'writes').read_text(),'b')
        self.assertEqual(self.states(),['Completed','Completed'])
        self.assert_final_log('PASS')

    def test_stop_while_waiting_retains_trusted_fail(self):
        self.launch("ctx.input('Wait')",fail=True)
        self.wait('task1','Waiting')
        self.assertEqual(self.stop().status_code,200)
        self.assertEqual(self.wait('task1',None)['testcases'][0]['status'],'Failed')
        self.assert_final_log('FAIL')
        self.assertEqual((self.root/'writes').read_text(),'ba')
        with self.Session() as session:
            row=session.query(TaskTestCase).filter_by(task_id='task1').one()
            self.assertIn('OBS001', row.log_text)
            self.assertIn('Judgement: FAIL', row.log_text)
            self.assertIn('Cleanup b Completed', row.log_text)

    def test_author_error_cleanup_before_next(self):
        self.launch("raise ValueError('bad author')",second=True)
        self.assertEqual(self.statuses(self.wait('task1',None)),['Error','Passed'])
        self.assertEqual((self.root/'writes').read_text(),'ba')

    def test_platform_error_needs_recovery_then_next(self):
        self.launch("from case_events import PlatformError; raise PlatformError('tool fault')",second=True)
        result=self.wait('task1','Interrupted')
        self.assertEqual(self.statuses(result),['Error','TBD'])
        self.assertEqual(self.client.post(self.url+'resume',json=dict(action='checkpoint',
                         execution_token=self.read()['execution_token'])).status_code,409)
        self.assertEqual(self.action('resume').status_code,200)
        self.assertEqual(self.statuses(self.wait('task1',None)),['Error','Passed'])

    def test_failure_pauses_recheck_retry_manual_resume(self):
        old=self.launch(broken=True,second=True,fail=True)
        self.wait('task1','Interrupted')
        self.assertEqual(self.states(),['Pending','Failed'])
        self.assertEqual(self.safety()['provisional_status'],'Failed')
        self.assertTrue(self.safety()['operator_required'])
        self.assertEqual(self.safety()['actions'], [])
        view=self.client.get(self.url+'safety',environ_overrides={'REMOTE_USER':'operator'}).json
        self.assertEqual(view['actions'], ['recheck','retry','manual','waive'])
        self.assertTrue(view['progress']['steps'])
        self.assertFalse(self.client.get('/api/tasks/task1/summary').json['can_resume'])
        with self.Session() as s:
            self.assertIsNone(s.query(TaskTestCase).filter_by(task_id='task1',testcase_id=self.ids[0]).one().result_json)
        self.assertEqual(self.action('retry',key='a').status_code,409)
        self.assertEqual(self.action('retry',key='b',execution_token=old).status_code,409)
        self.assertEqual(self.action('recheck',key='b').status_code,200)
        self.wait('task1','Interrupted')
        self.assertEqual((self.root/'writes').read_text(),'b')
        self.assertEqual(self.states(),['Pending','Blocked'])
        (self.root/'broken').unlink()
        self.assertEqual(self.action('retry',key='b').status_code,200)
        self.wait('task1','Interrupted')
        self.assertEqual(self.states(),['Completed','Completed'])
        self.assertEqual((self.root/'writes').read_text(),'bba')
        self.assertEqual(self.action('resume').status_code,200)
        self.assertEqual(self.statuses(self.wait('task1',None)),['Failed','Passed'])
        self.assert_final_log('FAIL')

    def test_replaced_device_no_write_manual_gates(self):
        self.launch("(root/'serial').write_text('DUT-B')")
        self.wait('task1','Interrupted')
        self.assertFalse((self.root/'writes').exists())
        self.assertEqual(self.action('manual',key='b').status_code,409)
        opts=dict(key='b',criteria='Read panel LED',verified=True)
        self.assertEqual(self.action('manual',actor='outsider',**opts).status_code,403)
        self.assertEqual(self.action('manual',evidence=' ',**opts).status_code,409)
        self.assertEqual(self.action('manual',**opts).status_code,200)
        self.wait('task1','Interrupted')
        self.assertEqual(self.states(),['Blocked','Completed'])
        self.assertEqual(self.action('manual',**dict(opts,key='a')).status_code,409)
        self.assertFalse((self.root/'writes').exists())

    def confirm(self,action,**extra):
        response=self.action(action,**extra)
        self.assertEqual(response.status_code,200,response.json)
        nonce=response.json['confirmation']
        self.assertEqual(self.action(action,confirmation=nonce,reason='changed',**extra).status_code,409)
        self.assertEqual(self.action(action,confirmation=nonce,**extra).status_code,200)
        return nonce

    def test_waiver_pending_proof_restart_ip_edit_and_release(self):
        self.launch("(root/'b').write_text('foreign')",second=True)
        self.wait('task1','Interrupted')
        self.assertEqual(self.states(),['Pending','Blocked'])
        self.assertEqual(self.start('task2').status_code,409)
        self.confirm('waive',key='b',disposition='quarantined')
        self.assertEqual(self.states(),['Pending','Waived'])
        self.assertEqual(self.action('waive',key='a',disposition='repair').status_code,409)
        self.confirm('waive',key='a',disposition='repair',impossible='board returned to vendor')
        self.assertEqual(self.statuses(self.wait('task1',None)),['Block','TBD'])
        self.assert_final_log('Block')
        self.assertEqual(self.safety()['state'],'Held')
        self.assertEqual(self.client.put('/api/tasks/task1/settings',json={'host':'https://changed.invalid'}).status_code,200)
        ps.migrate_current_state(self.engine,self.root/'upgrade.log')
        self.assertEqual(self.start().status_code,409)
        self.assertEqual(self.start('task2').status_code,409)
        self.assertEqual(self.client.post('/api/delete_project',json={'project':'Project'}).status_code,409)
        self.assertEqual(self.action('release',disposition='replaced').status_code,409)
        self.confirm('release',disposition='replaced',workers_stopped=True,connections_closed=True)
        self.assertEqual(self.safety()['state'],'Released')
        self.assertEqual(self.safety()['audit'][-1]['actor'],'operator')
        self.assertFalse((self.root/'writes').exists())

    def test_unresolved_stop_then_verified(self):
        self.create("""TEST_CASE={'schema_version':1,'name':'Write','test_method':[
        {'step_number':1,'step':'Write','commands':{'set':{'recovery':'manual_required'}}}]}
def run(ctx):
    with ctx.step(1) as step:
        step.redfish.post('/redfish/v1/test',command_id='set')
""")
        self.assertEqual(self.start().status_code,200)
        self.wait('task1','Interrupted')
        self.assertTrue(self.safety()['unresolved'])
        self.assertEqual(self.action('resolve_write',settled=True).status_code,409)
        self.stop()
        self.assertEqual(self.action('resolve_write',settled=True).status_code,200)
        self.wait('task1',None)
        self.assertEqual(self.safety()['state'],'Released')

    def test_normal_failed_restore_does_not_repeat_after_stop(self):
        self.launch("ctx.restore_cleanup('b')", broken=True)
        self.wait('task1','Interrupted')
        self.assertEqual(self.states(),['Pending','Failed'])
        self.assertEqual(self.stop().status_code,200)
        self.wait('task1','Interrupted')
        self.assertEqual(self.states(),['Pending','Failed'])
        self.assertEqual((self.root/'writes').read_text(),'b')
        (self.root/'broken').unlink()
        (self.root/'b').write_text('off')
        self.assertEqual(self.action('recheck',key='b').status_code,200)
        self.wait('task1',None)
        self.assertEqual((self.root/'writes').read_text(),'ba')

    def test_worker_crash_unwinds_and_requires_recovery(self):
        self.launch("import os; os._exit(11)",second=True)
        result = self.wait('task1','Interrupted')
        self.assertEqual(self.statuses(result),['Error','TBD'])
        self.assertEqual((self.root/'writes').read_text(),'ba')
        self.assertEqual(self.action('resume').status_code,200)
        self.assertEqual(self.statuses(self.wait('task1',None)),['Error','Passed'])

    def test_restart_fences_orphan_then_checks_identity(self):
        self.create(SOURCE.replace('ROOT_PATH',repr(str(self.root))))
        with patch.object(batches,'dispatch'):
            old = self.start().json['execution_token']
        with self.Session() as s:
            task = s.get(Task,'task1')
            task.execution_worker_id = 'lost'
            lock = s.query(ResourceLock).one()
            lock.stack = [dict(key='b',target='b',step=1,case_id=self.ids[0],attempt=0,
                               device_id='DUT-A',probe='probe',restore='restore',
                               state='Running',original='off',changed='on')]
            s.commit()
        (self.root/'b').write_text('on')
        ps.migrate_current_state(self.engine,self.root/'restart.log')
        self.assertEqual(self.states(),['Blocked'])
        self.assertTrue(self.safety()['orphan'])
        with self.assertRaises(ps.StateError):
            batches.record(self.Session,dict(task_id='task1',execution_token=old,session_id='lost'),
                           dict(type='cleanup_state',data=dict(key='b',state='Completed')))
        self.assertEqual(self.action('retry',key='b').status_code,409)
        self.assertEqual(self.stop().status_code,200)
        self.assertEqual(self.action('verify_stopped',workers_stopped=True,connections_closed=True).status_code,200)
        self.assertEqual(self.action('retry',key='b').status_code,200)
        self.wait('task1',None)
        self.assertEqual(self.states(),['Completed'])
        self.assertEqual((self.root/'writes').read_text(),'b')

    def test_manual_resolution_retains_priority_and_records_actor(self):
        self.launch(broken=True,fail=True)
        self.wait('task1','Interrupted')
        (self.root/'broken').unlink()
        (self.root/'b').write_text('off')
        opts=dict(criteria='Read panel LED',verified=True,key='b')
        self.assertEqual(self.action('manual',**opts).status_code,200)
        self.assertEqual(self.statuses(self.wait('task1',None)),['Failed'])
        audit=next(r for r in self.safety()['audit'] if r['action']=='manual')
        self.assertEqual(audit['actor'],'operator')
        self.assertTrue(all(audit[k] for k in ('time','criteria','reason','evidence')))
        self.assertEqual((self.root/'writes').read_text(),'ba')

    def test_unknown_console_port(self):
        self.create(parallel.fixtures.SOURCE.replace('Service entry','Console'))
        for task,cmd in [('task1','custom'),('task2','telnet 0 9001')]:
            response=self.client.put('/api/tasks/'+task+'/settings',json=dict(host='https://'+task+'.invalid',
                                     cs_host='console.invalid',dut_connect_cmd=cmd))
            self.assertEqual(response.status_code,200)
        with patch.object(batches,'dispatch'):
            self.assertEqual(self.start().status_code,200)
            self.assertEqual(self.start('task2').status_code,409)
        self.stop()

    def test_cleanup_required_before_write(self):
        source = SOURCE.replace('ROOT_PATH',repr(str(self.root))).replace(
            "'step_number':1", "'step_number':1,'commands':{'set':{'recovery':'manual_required','cleanup':'a'}}")
        source = source.replace("'schema_version':1","'schema_version':1,'command_routes':{'host':{'method':'ssh'}}")
        source = source.replace("'step_number':1","'step_number':1,'route':'host'")
        source = source.replace("    for key in 'ab':", "    step.shell.run('invalid',command_id='set')\n    for key in 'ab':")
        self.create(source)
        self.assertEqual(self.client.post(self.url+'start',json={'testcase_ids':self.ids}).status_code,409)
        self.assertEqual(self.start().status_code,200)
        self.assertEqual(self.statuses(self.wait('task1',None)),['Error'])
        with self.Session() as s:
            result=json.loads(s.query(TaskTestCase).filter_by(task_id='task1').one().result_json)
            self.assertFalse(any(e['type']=='command' for e in result['recovery']))
            self.assertIn('Register Cleanup',result['error']['message'])

    def test_ambiguous_restore_is_never_resent_by_retry_or_stop(self):
        from test_case_m1 import ROUTE
        source = SOURCE.replace('ROOT_PATH',repr(str(self.root))).replace(
            "'schema_version':1", "'schema_version':1,'command_routes':"+repr({'r':ROUTE}))
        source = source.replace("'step_number':1", "'step_number':1,'route':'r',"
                                "'commands':{'undo':{'recovery':'manual_required','cleanup':'b'}}")
        source = source.replace("    if not (root/'broken').exists():", '''
    if target=='b':
        from case_commands import Tools
        from case_transport import HTTP, failure
        Tools.http = lambda *args: HTTP(evidence_ids=[],error=failure(TimeoutError(),'request'))
        io.redfish.patch('/redfish/v1/fixture',command_id='undo',body={'value':original})
    if not (root/'broken').exists():''')
        self.create(source)
        self.assertEqual(self.start().status_code,200)
        self.wait('task1','Interrupted')
        self.assertTrue(self.safety()['unresolved'])
        self.assertEqual(self.action('retry',key='b').status_code,409)
        self.assertEqual(self.stop().status_code,200)
        self.assertEqual(self.action('retry',key='b').status_code,409)
        (self.root/'b').write_text('off')
        self.assertEqual(self.action('recheck',key='b').status_code,200)
        self.wait('task1',None)
        self.assertEqual(self.states(),['Completed','Completed'])
        self.assertEqual((self.root/'writes').read_text(),'ba')
