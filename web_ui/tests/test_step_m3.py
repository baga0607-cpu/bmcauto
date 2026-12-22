"""Verify the published author example, RF transport failures and structured output offline."""
import json
import runpy
import unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import patch

import requests
from case_recovery import run_module
from case_steps import progress
from report_html import legacy_method_body
from single_case import metadata
from test_case_m1 import HOST, response
from test_rf01_v1_cases import ROOT, CASE_FILENAMES


class StepMigration(unittest.TestCase):
    def execute(self, module, send):
        events = []
        context = dict(redfish=dict(host=HOST), case_settings={'expected_redfish_version':'1.20.0'})
        with patch('requests.Session.get', side_effect=send):
            result = run_module(module, None, context, ([], events.append))
        self.assertFalse(result.get('error'), result.get('error'))
        self.assertTrue(result['evidence'])
        return result, events

    def test_guide_is_executable(self):
        guide = Path(__file__).resolve().parents[2] / 'docs/case-py-author-guide-v1.md'
        source = guide.read_text(encoding='utf8').split('```python',1)[1].split('```',1)[0]
        definition = metadata(source)
        namespace = {}
        exec(source, namespace)
        for code, expected in [(200,'PASS'), (404,'FAIL'), (None,'Block')]:
            with self.subTest(code=code):
                def send(*args, **kwargs):
                    if code is None:
                        raise requests.ReadTimeout()
                    return response(code)
                result, events = self.execute(NS(**namespace), send)
                self.assertEqual(result['status'], expected)
                saved = progress(definition['test_method'], events[:-1], 'Stopped')
                self.assertEqual(saved['evidence'],result['evidence'])
                self.assertEqual(saved['steps'],result['steps'])
                self.assertEqual(saved['status'], 'FAIL' if code == 404 else 'NR')

    def test_all_rf_timeouts_and_truncated_bodies(self):
        def broken(chunk):
            yield b'{"v1":'
            raise requests.exceptions.ChunkedEncodingError()
        for name in CASE_FILENAMES.values():
            module = NS(**runpy.run_path(str(ROOT/name)))
            for partial in (True,False):
                with self.subTest(name=name, partial=partial):
                    def send(*args, **kwargs):
                        if not partial:
                            raise requests.ReadTimeout()
                        return NS(status_code=200, headers={}, iter_content=broken)
                    result, _ = self.execute(module, send)
                    self.assertEqual(result['status'],'Block')
                    self.assertNotIn('FAIL', [obs['judgement'] for step in result['steps']
                        for cp in step['checkpoints'].values() for obs in cp['observations']])
                    self.assertTrue(all(not v['generated']['complete'] for v in result['evidence'].values()))

    def test_partial_resource_traversal_preserves_observation_without_final_pass(self):
        module = NS(**runpy.run_path(str(ROOT/CASE_FILENAMES[9])))
        root = {'@odata.id':'/redfish/v1/', '@odata.type':'#ServiceRoot.ServiceRoot',
                'Systems':{'@odata.id':'/redfish/v1/Systems'}}
        result, _ = self.execute(module, [response(body=json.dumps(root)), requests.ReadTimeout()])
        self.assertEqual(result['status'], 'Block')
        cp = result['steps'][1]['checkpoints']['resource_identity_evidence']
        self.assertEqual(cp['status'], 'Incomplete')
        self.assertIsNone(cp['judgement'])
        self.assertEqual([o['judgement'] for o in cp['observations']], ['PASS'])

    def test_structured_report_preserves_order_and_partial_facts(self):
        observation = dict(timestamp='2026-12-22T02:03:04.123456+00:00', observation_id='OBS001',
            sequence=1, judgement='FAIL', target_id='BMC-2', actual=None, reason='<bad>', evidence_ids=['EV1'])
        a = dict(expected='First',status='Incomplete',judgement=None,observations=[observation],reason='Timeout')
        b = dict(expected='Second',status='Not executed',judgement=None,observations=[],reason='Unavailable')
        result = dict(steps=[dict(step_number=1,status='Stopped',records=[False],checkpoints=dict(b=b,a=a))],
            cleanup=[dict(state='Waived',key='restore',reason='Replaced')], error=dict(source='Case Error',message='Stopped'))
        meta = dict(test_method=[dict(step='Read',checkpoints=dict(a={},b={}))])
        html = legacy_method_body(json.loads(json.dumps(result)),meta)
        self.assertLess(html.index('First'),html.index('Second'))
        for part in ('FAIL 1','OBS001','Actual: null','BMC-2','EV1','&lt;bad&gt;','Incomplete','Timeout',
                     'Records: [false]','10:03:04+08:00','Not executed','Waived','Replaced','Case Error'):
            self.assertIn(part,html)
        self.assertNotIn('Judgement:',html)
        self.assertNotIn('<bad>',html)
