"""Exercise the same Flask endpoints and header boundary as the desktop server."""
import os
import unittest
from unittest.mock import patch
from flask import Flask, request
from operator_login import install


class Login(unittest.TestCase):
    def setUp(self):
        self.clock = 0
        self.auth = patch.dict(os.environ, BMC_SAFETY_OPERATORS=r'LAB\Jane')
        self.auth.start()
        self.addCleanup(self.auth.stop)
        app = Flask(__name__)
        install(app, principal=r'LAB\Jane', protect=lambda b:b, clock=lambda:self.clock)
        @app.post('/api/tasks/test/execution/safety')
        def protected():
            return request.environ.get('REMOTE_USER') or ('Denied',403)
        self.c = app.test_client()
        self.local = 'http://127.0.0.1:5000'

    def send(self, path, ticket=None, origin=None, addr='127.0.0.1', **data):
        headers = {'Origin':origin or self.local,'X-Remote-User':r'LAB\Jane','Remote-User':r'LAB\Jane'}
        if ticket:
            headers['X-BMCAgent-Session'] = ticket
        return self.c.post('/api/'+path,base_url=self.local,json=data,headers=headers,
                           environ_overrides={'REMOTE_ADDR':addr})

    def code(self):
        import base64
        resp=self.c.post('/api/operator/challenge',base_url=self.local,
                         headers={'X-BMCAgent-Local':'1'})
        return base64.b64decode(resp.json['protected']).decode()

    def test_one_time_login_and_local_session(self):
        path='tasks/test/execution/safety'
        self.assertEqual(self.send(path).status_code,403)
        code=self.code()
        ticket=self.send('operator/login',code=code).json['session']
        self.assertEqual(self.send('operator/login',code=code).status_code,403)
        self.assertEqual(self.send(path,ticket).text,r'LAB\Jane')
        self.assertEqual(self.send(path,ticket,origin='http://elsewhere.invalid').status_code,403)
        self.assertEqual(self.send(path,ticket,addr='192.0.2.1').status_code,403)
        self.assertEqual(self.send('operator/logout',ticket).status_code,200)
        self.assertEqual(self.send(path,ticket).status_code,403)

    def test_expiry_and_revocation(self):
        code=self.code()
        self.clock+=61
        self.assertEqual(self.send('operator/login',code=code).status_code,403)
        ticket=self.send('operator/login',code=self.code()).json['session']
        self.clock+=901
        self.assertEqual(self.send('tasks/test/execution/safety',ticket).status_code,403)
        ticket=self.send('operator/login',code=self.code()).json['session']
        os.environ['BMC_SAFETY_OPERATORS']=''
        self.assertEqual(self.send('tasks/test/execution/safety',ticket).status_code,403)
        self.assertEqual(self.c.post('/api/operator/challenge',base_url=self.local,
                         headers={'X-BMCAgent-Local':'1'}).status_code,403)

    def test_forwarded_remote_or_browser_challenge_is_denied(self):
        for change in ({'Origin':self.local},{'X-Forwarded-For':'127.0.0.1'},
                       {'Sec-Fetch-Site':'cross-site'},{'Host':'example.invalid:5000'}):
            headers={'X-BMCAgent-Local':'1',**change}
            self.assertEqual(self.c.post('/api/operator/challenge',base_url=self.local,
                                         headers=headers).status_code,403)
        self.assertEqual(self.c.post('/api/operator/challenge',base_url=self.local,
                                     environ_overrides={'REMOTE_ADDR':'192.0.2.2'},
                                     headers={'X-BMCAgent-Local':'1'}).status_code,403)

    def test_new_login_invalidates_preceding_session(self):
        path='tasks/test/execution/safety'
        old=self.send('operator/login',code=self.code()).json['session']
        new=self.send('operator/login',code=self.code()).json['session']
        self.assertEqual(self.send(path,old).status_code,403)
        self.assertEqual(self.send(path,new).status_code,200)
        self.assertEqual(self.send(path,'bogus',operator=r'LAB\Jane').status_code,403)
