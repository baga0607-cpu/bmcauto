"""Task-scoped Test Log read model. No Case code, live database or DUT required."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

from flask import Flask
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import plan_state
from case_events import Journal
from models import Base, ExecutionBatch, ExecutionEvent, Project, ProjectPlan, Task, TaskTestCase, TestCase


class LogSnapshotTest(unittest.TestCase):
    url = '/api/tasks/t/testcases/a/logs'

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        engine = create_engine('sqlite:///' + str(self.root / 'test.db'))
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.session = sessionmaker(bind=engine)
        with self.session.begin() as s:
            s.add(Project(id='p', name='Project'))
            s.add(ProjectPlan(id='plan', name='Plan', project_id='p'))
            for key in ('t', 'peer'):
                s.add(Task(id=key, name=key, plan_id='plan', environment_config='{"password":"PRIVATE"}'))
            for key in ('a', 'b'):
                s.add(TestCase(system_id=key, plan_id='plan', display_name='Changed '+key, script_path=key))
            s.flush()
            s.add(TaskTestCase(task_id='t', testcase_id='a', position=0, status='TBD'))
        app = Flask(__name__)
        plan_state.install_routes(app, dict(DbSession=self.session, WORKSPACE_DIR=self.root,
                                            MAIN_PROGRAM_DIR=self.root, run_sessions={}))
        self.client = app.test_client()
        self.methods = [dict(step_number=1, step='Saved action', checkpoints={
            'z': dict(expected='first'), 'a': dict(expected='second')})]

    def save(self, **values):
        with self.session.begin() as s:
            row = s.query(TaskTestCase).one()
            for k, v in values.items():
                setattr(row, k, v)

    def get(self, query='structured=1'):
        r = self.client.get(self.url + '?' + query)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers['Cache-Control'], 'no-store')
        self.assertNotIn(b'PRIVATE', r.data)
        return r.get_json()

    def test_scope_empty_and_manual_only(self):
        for url in (self.url.replace('/t/', '/peer/'), self.url.replace('/a/', '/b/'),
                    self.url.replace('/t/', '/not-found/')):
            self.assertEqual(self.client.get(url+'?structured=1').status_code, 404)
        self.save(status='Passed', manual_override_json=json.dumps(dict(status='Passed', reason='Review')))
        result = self.get()
        self.assertEqual((result['phase'], result['run_id'], result['execution_status']), ('Empty', None, None))
        self.assertEqual(result['manual_override']['reason'], 'Review')
        self.assertFalse(result['facts'] or result['steps'] or result['log_text'])

        self.assertFalse(self.get('structured=preview')['has_log'])

    def test_preview_only_shares_step_fields_and_conditional_note(self):
        doc = dict(steps=[dict(step_number=1, status='Completed', outcome=dict(outcome='Success', actual='PRIVATE'),
                               checkpoints={'z':dict(judgement='C-PASS', observations=[
                                   dict(judgement='C-PASS', note='Check version', actual='PRIVATE'),
                                   dict(judgement='PASS', actual='PRIVATE')])})])
        self.save(result_json=json.dumps(doc), log_text='PRIVATE')
        view = self.get('structured=preview')
        self.assertTrue(view['has_log'])
        cp = view['steps'][0]['checkpoints'][0]
        self.assertEqual(cp['note'], 'Check version')
        self.assertNotIn('observations', cp)
        self.assertNotIn('log_text', view)

    def test_legacy_split_malformed_and_old_clients(self):
        self.save(log_text='one\r\n💾', api_log_text='two', result_json='{}')
        text = self.client.get(self.url+'?text_only=1').get_json()
        self.assertEqual(text, self.client.get(self.url+'?structured=1&text_only=1').get_json())
        self.assertEqual(self.get()['log_text'], text['log_text'])
        self.assertIn('two', text['log_text'])
        self.assertTrue(self.get('structured=preview')['has_log'])
        self.assertNotIn('facts', self.client.get(self.url).get_json())
        self.save(result_json='{')
        result = self.get()
        self.assertEqual(result['log_text'], text['log_text'])
        self.assertIn('invalid_record', result['limitations'])

    def test_saved_definition_pool_and_override_are_independent(self):
        history = []
        j = Journal([], history.append, ())
        j.accept('begin', dict(source='PRIVATE', settings={'a':'PRIVATE'}), generated=dict(scope='run.0'))
        j.accept('input', dict(prompt='PRIVATE'), generated=dict(value='PRIVATE'))
        j.accept('command', dict(step=1, key='x', tool='http', stage='received',
                                 request=dict(auth='PRIVATE', method='get')),
                 generated=dict(evidence_ids=['run.0/EV0001'], attachment='PRIVATE', status_code=200))
        observations = []
        for i in (1,2):
            data = dict(key='z', step=1, sequence=i, observation_id='OBS'+str(i), judgement='FAIL',
                        actual={'value':i}, reason='Observed', evidence_ids=['run.0/EV0001'])
            event = j.accept('observation', data)
            observations.append(dict(data, timestamp=event['timestamp']))
        doc = dict(status='Failed', case_name='Saved name', recovery=history, settings={'a':'PRIVATE'},
                   report_definition=dict(test_method=self.methods),
                   steps=[dict(step_number=1, checkpoints={'z':dict(observations=observations)})])
        self.save(log_text='raw', status='Passed', result_json=json.dumps(doc),
                  manual_override_json=json.dumps(dict(status='Passed',reason='manual')))
        view = self.get('structured=preview')
        self.assertTrue({'facts','records','log_text','evidence_pools'}.isdisjoint(view))
        self.assertNotIn('observations', view['steps'][0]['checkpoints'][0])
        obj = self.get('structured=1&if_run='+view['run_id'])
        self.assertEqual((obj['case_name'],obj['status'],obj['execution_status']), ('Saved name','Passed','Failed'))
        self.assertEqual(obj['steps'][0]['action'], 'Saved action')
        checks = obj['steps'][0]['checkpoints']
        self.assertEqual([(c['key'],c['label']) for c in checks], [('z','A'),('a','B')])
        self.assertEqual(checks[0]['counts'], {'FAIL':2})
        self.assertEqual(obj['evidence_pools'], [['run.0/EV0001']])
        self.assertEqual(checks[0]['observations'], [3,4])
        self.assertEqual([f['position'] for f in obj['facts']], list(range(5)))
        self.assertEqual(self.client.get(self.url+'?structured=1&if_run=old').status_code, 409)
        self.assertEqual(self.client.get(self.url).get_json()['result'], doc)

    def test_live_interruption_and_restart_do_not_publish_a_final_verdict(self):
        history = []
        j = Journal([], history.append, ())
        j.accept('begin', {}, generated=dict(scope='live.0'))
        j.accept('step_start', dict(step=1))
        j.accept('cp_start', dict(step=1, key='z', status='Running'))
        history.append(dict(type='interruption',time='2026-12-23T19:15:01+00:00',reason='PRIVATE'))
        with self.session.begin() as s:
            task = s.get(Task,'t')
            task.execution_active = True
            task.execution_token = 'PRIVATE'
            s.add(ExecutionBatch(task_id='t',phase='Interrupted',snapshots=[
                dict(id='a', scope='live', name='Frozen', metadata=dict(test_method=self.methods), source='PRIVATE')]))
            s.flush()
            for e in history:
                s.add(ExecutionEvent(task_id='t',case_id='a',attempt=0,payload=e))
        live = self.get()
        self.assertEqual(live['case_name'], 'Frozen')
        self.assertEqual(live['phase'], 'Interrupted')
        self.assertIsNone(live['execution_status'])
        self.assertEqual(live['steps'][0]['status'],'Interrupted')
        self.assertEqual(live['facts'][-1]['timestamp'],history[-1]['time'])
        with self.session.begin() as s:
            batch = s.get(ExecutionBatch,'t')
            batch.attempt = 1
            batch.phase = 'Running'
            s.add(ExecutionEvent(task_id='t',case_id='a',attempt=0,
                                 payload=dict(type='recovery',action='restart')))
            new = Journal([],lambda e:s.add(ExecutionEvent(task_id='t',case_id='a',attempt=1,payload=e)),())
            new.accept('begin',{},generated=dict(scope='live.1'))
        next_run = self.get()
        self.assertNotEqual(live['run_id'],next_run['run_id'])
        self.assertEqual(next_run['facts'][-1]['run_attempt'],1)
        self.assertEqual(next_run['steps'][0]['status'],'Pending')
        with self.session.begin() as s:
            task = s.get(Task,'t')
            task.execution_active = False
            row = s.query(TaskTestCase).one()
            journal = [e.payload for e in s.query(ExecutionEvent).order_by(ExecutionEvent.id)]
            row.result_json = json.dumps(dict(status='Block', recovery=journal, case_name='Frozen'))
            s.query(ExecutionEvent).delete()
            s.query(ExecutionBatch).delete()
        saved = self.get('structured=1&if_run='+next_run['run_id'])
        self.assertEqual(saved['execution_status'],'Block')
        self.assertEqual(saved['facts'], next_run['facts'])
