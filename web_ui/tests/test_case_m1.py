"""Milestone 1. Exercise live code, JSON recovery and worker boundaries without DUT traffic."""
import io
import json
import runpy
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import patch

import requests
from case_commands import restore, snapshot
from case_events import CaseError, Interrupted, PlatformError, Journal
from case_log import CaseLog
from case_recovery import run_module
from case_transport import HTTP, IPMI, Shell, ipmi_fields
from single_case import metadata

HOST = 'https://unit.invalid'
ROUTE = {'from':'bmcagent', 'to':'bmc', 'method':'redfish', 'lan_port':'task.bmc.lan_ports.port1',
         'username':'task.bmc.username', 'password':'task.bmc.password'}


def response(code=200, body='{}', headers=None):
    return NS(status_code=code, content=body.encode(), text=body, headers=headers or {})


def definition(target=False):
    return dict(schema_version=1, name='Check', command_routes={'r':ROUTE},
                test_method=[dict(step_number=1, step='Inspect', route='r', checkpoints={
                    'check':dict(expected='OK', target_required=target)})])


def exercise(run, events, meta=None, writer=None, **extra):
    context = dict(redfish=dict(host=HOST), log=CaseLog(io.StringIO(), lambda e:None), **extra)
    return run_module(NS(TEST_CASE=meta or definition(), run=run), None, context,
                      (json.loads(json.dumps(events)), writer or events.append))


def complete(step, verdict='PASS', **fields):
    step.outcome('Success')
    cp = step.checkpoint('check')
    cp.start()
    cp.observe(verdict, actual=None, **fields)
    cp.finish()
    step.finish()


class Contract(unittest.TestCase):
    def test_order_records_and_interleaving(self):
        meta = definition(True)
        meta['test_method'][0]['checkpoints']['b'] = dict(expected='Other', target_required=False)
        meta['test_method'].append(dict(step_number=2, step='Next'))
        def run(ctx):
            s = ctx.step(1)
            s.start()
            a, b = s.checkpoint('check'), s.checkpoint('b')
            b.start()
            a.start()
            s.record(None)
            s.outcome('Success', actual=False)
            a.observe('PASS', actual=0, target_id='A')
            b.observe('C-PASS', actual='', note='exception')
            s.record('after')
            a.observe('PASS', actual=None, target_id='A')
            a.finish()
            b.finish()
            s.finish()
            ctx.skip_remaining('Optional')
        result = exercise(run, [], meta)
        self.assertEqual(result['status'], 'C-PASS', result.get('error'))
        step = result['steps'][0]
        self.assertEqual(step['records'], [None,'after'])
        self.assertIs(step['outcome']['actual'], False)
        a = step['checkpoints']['check']['observations']
        self.assertEqual([(o['observation_id'],o['sequence']) for o in a], [('OBS001',1),('OBS003',2)])
        self.assertRegex(a[0]['timestamp'], r'\.\d{6}\+08:00$')

    def test_contract_errors_are_latched(self):
        for bad in (lambda s,c:s.finish(),lambda s,c:c.finish(),
                    lambda s,c:c.observe('PASS'), lambda s,c:c.observe('PASS',actual=0,target_id='x'),
                    lambda s,c:c.observe('FAIL',actual=0),lambda s,c:c.observe('C-PASS',actual=0),
                    lambda s,c:c.observe('PASS',actual=0,evidence_ids=['other']),
                    lambda s,c:s.outcome('Failure',reason='why'), lambda s,c:s.outcome('Failure',note='impact'),
                    lambda s,c:s.skip('later'),lambda s,c:s.record(float('nan'))):
            def run(ctx):
                s = ctx.step(1)
                s.start()
                c = s.checkpoint('check')
                c.start()
                try:
                    bad(s,c)
                except Exception:
                    pass
                s.redfish.get('/redfish')
            with patch('requests.Session.get') as get:
                result = exercise(run, [])
            self.assertEqual(result['error']['source'], 'Case Error')
            self.assertEqual(result['status'], 'Error')
            get.assert_not_called()

    def test_outcome_forbids_io(self):
        def run(ctx):
            s = ctx.step(1)
            s.start()
            s.outcome('Success')
            s.redfish.get('/')
        with patch('requests.Session.get') as get:
            self.assertEqual(exercise(run, [])['status'],'Error')
            get.assert_not_called()

    def test_failure_and_incomplete(self):
        for mode, expected in [('reject','PASS'),('blocked','Block'),('incomplete','Block'),
                               ('negative','FAIL'),('fault','FAIL')]:
            def run(ctx):
                s = ctx.step(1)
                s.start()
                c = s.checkpoint('check')
                c.start()
                if mode in ('negative','fault'):
                    c.observe('FAIL',actual=500,reason='unexpected')
                else:
                    c.observe('PASS',actual=403)
                if mode == 'fault':
                    raise ValueError('fault')
                if mode in ('negative','incomplete'):
                    c.incomplete('lost link')
                else:
                    c.finish()
                if mode == 'blocked':
                    ctx.block('required read')
                    ctx.block('lost dependency')
                s.outcome('Failure',reason='denied',note='checked refusal')
                s.finish()
            result = exercise(run, [])
            self.assertEqual(result['status'],expected)
            if mode == 'fault':
                self.assertEqual(result['error']['source'], 'Case Error')

    def test_error_classification(self):
        def run(ctx):
            ctx.step(1).start()
            raise ValueError('author')
        def fail(*args):
            raise OSError('disk')
        for body in (run,lambda ctx: int('bad')):
            self.assertEqual(exercise(body,[])['error']['source'],'Case Error')
        self.assertEqual(exercise(run,[],writer=fail)['error']['source'],'Platform Error')

    def test_target_policy(self):
        for target in (None,'',' leading','bad\tid','token=abc'):
            def run(ctx):
                s=ctx.step(1)
                s.start()
                complete(s,target_id=target)
            self.assertEqual(exercise(run, [], definition(True))['status'],'Error')

    def test_static_validation(self):
        d=definition()
        cp=d['test_method'][0]['checkpoints']
        cp['other']={'expected':'test'}
        cp['check']['target_required']=1
        with self.assertRaisesRegex(Exception,'(?s)check: target_required.*other: target_required'):
            metadata(f'TEST_CASE={d!r}\ndef run(ctx): pass')


class Replay(unittest.TestCase):
    def test_all_cuts(self):
        def run(ctx):
            step=ctx.step(1)
            step.start()
            cp=step.checkpoint('check')
            cp.start()
            for i in range(2):
                r=step.redfish.get('/same')
                cp.observe('PASS' if r.status_code == 200 else 'FAIL', actual=r.status_code,
                           reason='HTTP comparison',target_id='same',evidence_ids=r.evidence_ids)
            cp.finish()
            step.outcome('Success')
            step.finish()
        full=[]
        with patch('requests.Session.get',side_effect=[response(),response(500)]):
            result=exercise(run,full,definition(True))
        self.assertEqual(result['status'],'FAIL',result.get('error'))
        for i in range(len(full)+1):
            with self.subTest(cut=i):
                prefix=full[:i]+[dict(type='interruption')]
                n=sum(e['data'].get('stage')=='received' for e in full[:i])
                with patch('requests.Session.get',side_effect=[response(),response(500)][n:]) as get:
                    resumed=exercise(run,prefix,definition(True))
                self.assertEqual(get.call_count,2-n)
                self.assertEqual(resumed['status'],'FAIL',resumed['error'])
                observations=[e for e in prefix if e['type']=='observation']
                self.assertEqual(len(observations),2)
                self.assertEqual([e['data']['judgement'] for e in observations],['PASS','FAIL'])
                self.assertEqual([e for e in prefix[:i]],full[:i])
                self.assertEqual(resumed['steps'][0]['checkpoints']['check']['observations'][0]['timestamp'],
                                 observations[0]['timestamp'])

    def test_explicit_rf_sources_all_cuts(self):
        root='/redfish/v1/'
        child=root+'Systems'
        for number,expected in [(1,'PASS'),(2,'FAIL'),(12,'FAIL')]:
            source=next((Path(__file__).resolve().parents[2]/'test_assets/redfish').glob(f'rf_01_{number:03}*.py'))
            module=NS(**runpy.run_path(str(source)))
            def send(uri,**kwargs):
                if number==1:
                    return response(body=json.dumps(dict(v1=root)))
                if number==2:
                    return response(body='invalid JSON')
                if uri.endswith(child):
                    return response(body=json.dumps({'@odata.id':child,'@odata.type':'#ServiceRoot.ServiceRoot'}),
                                    headers={'Link':'</redfish/v1/>; path=/Systems'})
                return response(body=json.dumps({'@odata.id':root,'@odata.type':'#ServiceRoot.ServiceRoot',
                                                 'Systems':{'@odata.id':child}}),
                                headers={'Link':'</redfish/v1/>; rel=self'})
            def execute(events):
                ctx=dict(log=CaseLog(io.StringIO(),lambda e:None),redfish=dict(host=HOST),_case_scope='fixture')
                with patch('requests.Session.get',side_effect=send) as get:
                    run_module(module,None,ctx,(list(events),events.append))
                self.assertEqual(ctx['_tc_status'],expected)
                return get.call_count
            full=[]
            total=execute(full)
            for i in range(len(full)+1):
                with self.subTest(number=number,cut=i):
                    history=full[:i]+[dict(type='interruption')]
                    saved=sum(e.get('data',{}).get('stage')=='received' for e in history)
                    self.assertEqual(execute(history),total-saved)
                    self.assertEqual(history[:i],full[:i])
                    # Dispatches without a response may repeat. Compare accepted facts and their links.
                    def facts(events):
                        for event in events:
                            if 'data' not in event:
                                continue
                            data = dict(event['data'])
                            if event['type'] == 'command':
                                if data['stage'] == 'dispatching':
                                    continue
                                data.pop('attempt', None)
                                if data['stage'] == 'received':
                                    data['ids'] = event['generated']['evidence_ids']
                            yield event['type'], data
                    self.assertEqual(list(facts(history)), list(facts(full)))

    def test_reuse_and_divergence(self):
        uri='/redfish'
        def run(ctx):
            s=ctx.step(1)
            s.start()
            r=s.redfish.get(uri)
            self.assertEqual(r.status_code,404)
            self.assertEqual(r.json(),{'error':'missing'})
            complete(s,evidence_ids=r.evidence_ids)
        history=[]
        with patch('requests.Session.get',return_value=response(404,'{"error":"missing"}')) as get:
            self.assertEqual(exercise(run,history)['status'],'PASS')
            self.assertEqual(exercise(run,history)['status'],'PASS')
            uri='/changed'
            self.assertEqual(exercise(run,history)['error']['source'],'Case Error')
            history[1]['data']['step']=9
            self.assertEqual(exercise(run,history)['error']['source'],'Platform Error')
            get.assert_called_once()

    def test_verification_only(self):
        d=definition()
        d['test_method'][0]['commands']={'set':dict(recovery='verify_required',
            verify='platform.property_value',verify_uri='/state',property='mode',expected='on')}
        def run(ctx):
            s=ctx.step(1)
            s.start()
            r=s.redfish.patch('/object',body={'mode':'on'},command_id='set')
            self.assertIsNone(r.status_code)
            self.assertEqual(r.verification['outcome'],'completed')
            complete(s,evidence_ids=r.evidence_ids)
        history=[]
        with patch('requests.Session.get',side_effect=[response(),response(body='{"mode":"on"}')]), \
             patch('requests.Session.patch',side_effect=requests.Timeout()) as write:
            with self.assertRaises(Interrupted):
                exercise(run,history,d)
            self.assertEqual(exercise(run,history,d)['status'],'PASS')
            self.assertEqual(exercise(run,history,d)['status'],'PASS')
            write.assert_called_once()


class Transport(unittest.TestCase):
    def test_partial_timeout(self):
        def chunks(size):
            yield b'partial'
            raise requests.Timeout()
        r=response()
        r.iter_content=chunks
        def run(ctx):
            s=ctx.step(1)
            s.start()
            result=s.redfish.get('/redfish')
            self.assertEqual((result.status_code,result.content,result.complete),(200,b'partial',False))
            self.assertEqual(result.error.kind,'timeout')
            ctx.block('body incomplete')
            complete(s,evidence_ids=result.evidence_ids)
        history=[]
        with patch('requests.Session.get',return_value=r) as get:
            self.assertEqual(exercise(run,history)['status'],'Block')
            self.assertEqual(exercise(run,history)['status'],'Block')
            get.assert_called_once()

    def test_masking_and_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            body=b'{"Password":"invisible","Name":"OK"}'
            r=HTTP(content=body,headers=[['Set-Cookie','cookievalue']],evidence_ids=['one'])
            saved=snapshot(r,'attachment',Path(tmp),set())
            self.assertNotIn('invisible',str(saved))
            self.assertNotIn('cookievalue',str(saved))
            with self.assertRaises(Interrupted):
                restore('http',saved,Path(tmp))
            r.content,r.headers=b'archive',[]
            saved=snapshot(r,'attachment',Path(tmp),set())
            self.assertEqual(restore('http',saved,Path(tmp)),r)
            (Path(tmp)/saved['attachment']).write_bytes(b'corrupt')
            with self.assertRaises(PlatformError):
                restore('http',saved,Path(tmp))

    def test_shell_and_ipmi_replay(self):
        for method,kind,fact,verdict in [('ipmi','ipmi',IPMI(evidence_ids=[],returncode=0),'Block'),
                ('ssh','shell',Shell(evidence_ids=[],returncode=1),'PASS'),
                ('ssh','shell',Shell(evidence_ids=[],returncode=0,stdout='bad'),'FAIL')]:
            d=definition()
            d['command_routes']['r']={'method':method}
            d['test_method'][0]['commands']={'read':dict(recovery='read_only')}
            def run(ctx):
                s=ctx.step(1)
                s.start()
                if kind=='ipmi':
                    r=s.ipmi.run(['mc','info'],command_id='read')
                    if r.completion_code is None:
                        s.outcome('Failure',reason='no code',note='unavailable')
                        ctx.block('no protocol code')
                        s.checkpoint('check').not_executed('missing')
                        s.finish()
                else:
                    r=s.shell.run('query',command_id='read')
                    complete(s,'PASS' if r.returncode==1 else 'FAIL',reason='check',evidence_ids=r.evidence_ids)
            events=[]
            with patch('case_transport.Connections.process',return_value=fact) as sender:
                for _ in range(2):
                    result=exercise(run,events,d)
                    self.assertEqual(result['status'],verdict,result.get('error'))
                sender.assert_called_once()

    def test_sdk_and_input(self):
        def run(ctx):
            s=ctx.step(1)
            s.start()
            self.assertEqual(input('Question'),'yes')
            response=s.redfish.get('/redfish')
            self.assertEqual(response.status_code,500)
            complete(s,evidence_ids=response.evidence_ids)
        events=[]
        client=NS(get=lambda *a,**kw:NS(status=500,content=b'not json'))
        with patch('builtins.input',return_value='yes') as ask, patch.object(client,'get',wraps=client.get) as get:
            for _ in range(2):
                result=run_module(NS(TEST_CASE=definition(),run=run),client,
                   dict(log=CaseLog(io.StringIO(), lambda e:None),redfish=dict(host=HOST)),(list(events),events.append))
                self.assertEqual(result['status'],'PASS',result['error'])
            ask.assert_called_once()
            get.assert_called_once()

    def test_projection_and_stop(self):
        from case_steps import progress
        for status in ('FAIL','PASS'):
            def run(ctx):
                s=ctx.step(1)
                s.start()
                complete(s,status,reason='condition')
            events=[]
            exercise(run,events)
            i=next(i for i,e in enumerate(events) if e['type']=='observation')
            r=progress(definition()['test_method'],events[:i+1],'Stopped')
            self.assertEqual(r['steps'][0]['checkpoints']['check']['status'],'Stopped')
            self.assertEqual(r['status'],'FAIL' if status=='FAIL' else 'NR')
            self.assertEqual(progress(definition()['test_method'],events,'Stopped')['status'],status)

    def test_manual_and_repeatable(self):
        for policy in ('manual_required','repeatable'):
            d=definition()
            d['test_method'][0]['commands']={'set':dict(recovery=policy)}
            def run(ctx):
                s=ctx.step(1)
                s.start()
                r=s.redfish.post('/object',command_id='set')
                complete(s,evidence_ids=r.evidence_ids)
            history=[]
            with patch('requests.Session.post',side_effect=[requests.Timeout(),response()]) as send:
                with self.assertRaises(Interrupted):
                    exercise(run,history,d)
                if policy=='manual_required':
                    with self.assertRaises(Interrupted):
                        exercise(run,history,d)
                    send.assert_called_once()
                else:
                    self.assertEqual(exercise(run,history,d)['status'],'PASS')
                    self.assertEqual(exercise(run,history,d)['status'],'PASS')
                    self.assertEqual(send.call_count,2)

    def test_codes_and_truth(self):
        for result in (IPMI(returncode=0,evidence_ids=[]),Shell(returncode=1,evidence_ids=[]),HTTP(status_code=403,evidence_ids=[])):
            with self.assertRaises(TypeError):
                bool(result)
        self.assertIsNone(ipmi_fields(IPMI(returncode=0,stdout='00',evidence_ids=[]),True).completion_code)
        self.assertEqual(ipmi_fields(IPMI(stderr='rsp=0xc1',evidence_ids=[]),False).completion_code,193)

    def test_anonymous_redirects(self):
        def run(ctx):
            s=ctx.step(1)
            s.start()
            r=s.redfish.get('/redfish',auth='none',headers={'Authorization':'private'},redirects='same_origin')
            self.assertEqual(len(r.evidence_ids),2)
            complete(s,evidence_ids=r.evidence_ids)
        with patch('requests.Session.get',side_effect=[response(302,headers={'Location':'/ok'}),response(403)]) as get:
            result=exercise(run,[])
            self.assertEqual(result['status'],'PASS',result['error'])
            for call in get.call_args_list:
                self.assertFalse(call.kwargs['headers'])
                self.assertFalse(call.kwargs['allow_redirects'])
