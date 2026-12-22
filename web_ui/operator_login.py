"""Windows desktop only. A DPAPI-protected, single-use proof binds the
browser to the interactive account that started this local server."""
import base64
import ctypes
import os
import re
import secrets
import threading
import time

from flask import request, jsonify

from execution_safety import authorized


def windows_account():
    if os.name != 'nt':
        return None
    size = ctypes.c_ulong(512)
    name = ctypes.create_unicode_buffer(size.value)
    if not ctypes.windll.secur32.GetUserNameExW(2, name, ctypes.byref(size)):
        return None
    return name.value


def _dpapi(value, *, unlock=False):
    """Use the Windows CurrentUser context, never LocalMachine."""
    class Blob(ctypes.Structure):
        _fields_ = [('length', ctypes.c_ulong), ('data', ctypes.c_void_p)]
    buf = ctypes.create_string_buffer(value)
    data = Blob(len(value), ctypes.addressof(buf))
    result = Blob()
    api = ctypes.windll.crypt32
    call = api.CryptUnprotectData if unlock else api.CryptProtectData
    if not call(
            ctypes.byref(data), None, None, None, None, 1, ctypes.byref(result)):
        raise ctypes.WinError()
    try:
        return ctypes.string_at(result.data, result.length)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(result.data))


def install(app, *, principal, port=5000, protect=_dpapi, clock=time.monotonic):
    """Install once in the loopback launcher. Do not trust HTTP identity headers."""
    host = f'127.0.0.1:{port}'
    codes, sessions = {}, {}
    lock = threading.Lock()

    def local():
        return (request.remote_addr == '127.0.0.1' and request.host == host and
                not any(k in request.headers for k in ('Forwarded','X-Forwarded-For','X-Forwarded-Host')))

    def browser():
        origin = request.headers.get('Origin')
        return local() and (origin == 'http://' + host or
                            (request.method == 'GET' and not origin and
                             request.headers.get('Sec-Fetch-Site') == 'same-origin'))

    def prune():
        now = clock()
        for entries in (codes, sessions):
            for key, deadline in list(entries.items()):
                if deadline <= now or not authorized(principal):
                    del entries[key]

    def refused():
        return jsonify(error='Windows safety sign-in unavailable or expired.'),403

    @app.post('/api/operator/challenge')
    def challenge():
        if (not local() or 'Origin' in request.headers or 'Sec-Fetch-Site' in request.headers or
                request.headers.get('X-BMCAgent-Local') != '1' or not authorized(principal)):
            return refused()
        code = secrets.token_urlsafe(18)
        try:
            protected = protect(code.encode('ascii'))
        except OSError:
            return refused()
        with lock:
            prune()
            if len(codes) >= 8:
                return refused()
            codes[code] = clock()+60
        return jsonify(protected=base64.b64encode(protected).decode('ascii'))

    @app.post('/api/operator/login')
    def login():
        if not browser() or not request.is_json or not 0 < (request.content_length or 0) < 256:
            return refused()
        body = request.get_json(silent=True)
        code = body.get('code') if isinstance(body,dict) else None
        with lock:
            prune()
            if not isinstance(code,str) or not codes.pop(code,None):
                return refused()
            token = secrets.token_urlsafe(32)
            sessions.clear()
            sessions[token] = clock()+900
        return jsonify(session=token, operator=principal)

    @app.post('/api/operator/logout')
    def logout():
        if not browser():
            return refused()
        with lock:
            sessions.pop(request.headers.get('X-BMCAgent-Session'),None)
        return jsonify(status='ok')

    @app.before_request
    def identify_operator():
        request.environ.pop('REMOTE_USER',None)
        if not re.fullmatch(r'/api/tasks/[^/]+/execution/safety',request.path) or not browser():
            return
        with lock:
            prune()
            if request.headers.get('X-BMCAgent-Session') in sessions:
                request.environ['REMOTE_USER'] = principal
            request.environ['bmca.desktop_login'] = authorized(principal)


def sign_in_code(port=5000):
    """Only the interactive desktop user can open the server's challenge."""
    from http.client import HTTPConnection
    import json
    conn = HTTPConnection('127.0.0.1', port, timeout=5)
    try:
        conn.request('POST','/api/operator/challenge',headers={'X-BMCAgent-Local':'1'})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError('Sign-in unavailable')
        challenge = json.loads(response.read(4096))
        code = _dpapi(base64.b64decode(challenge['protected'], validate=True), unlock=True)
        if not re.fullmatch(rb'[A-Za-z0-9_-]{24}',code):
            raise ValueError('Invalid challenge')
        return code.decode('ascii')
    finally:
        conn.close()


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=5000)
    try:
        code = sign_in_code(parser.parse_args().port)
    except (OSError, KeyError, ValueError, AttributeError):
        raise SystemExit('Check Local mode, Windows account and safety operator list.')
    print('Enter this code in Execution safety within 60 seconds. Do not share it.')
    print(code)
