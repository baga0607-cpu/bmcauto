"""One physical attempt per call. No verdicts and no inference of protocol codes."""
import json
import os
import re
import shlex
import subprocess
from dataclasses import dataclass
from urllib.parse import urlsplit

import requests

from case_events import Interrupted, PlatformError


@dataclass(frozen=True)
class CommunicationError:
    kind: str
    stage: str
    message: str
    send_state: str


@dataclass(kw_only=True)
class Result:
    evidence_ids: list
    error: CommunicationError | None = None
    verification: dict | None = None

    def __bool__(self):
        raise TypeError('Compare protocol fields explicitly')


@dataclass(kw_only=True)
class HTTP(Result):
    status_code: int | None = None
    uri: str = ''
    headers: list | None = None
    content: bytes | None = None
    complete: bool = False

    @property
    def text(self):
        return self.content.decode('utf-8', 'replace') if self.content is not None else None

    def json(self):
        return json.loads(self.content)

    def values(self, name):
        return [v for k, v in self.headers or [] if k.lower() == name.lower()]


@dataclass(kw_only=True)
class Shell(Result):
    stdout: str | None = None
    stderr: str | None = None
    returncode: int | None = None
    combined: bool = False


@dataclass(kw_only=True)
class IPMI(Shell):
    completion_code: int | None = None
    code_source: str | None = None
    data: list | None = None


TYPES = {'http': HTTP, 'shell': Shell, 'ipmi': IPMI}


def failure(error, stage, sent='unknown'):
    if isinstance(error, (TimeoutError, requests.Timeout, subprocess.TimeoutExpired)) or 'timed out' in str(error).lower():
        kind = 'timeout'
    elif isinstance(error, ConnectionRefusedError) or 'refused' in str(error).lower():
        kind = 'refused'
        if stage == 'request' and (isinstance(error, ConnectionRefusedError) or 'NewConnectionError' in str(error)):
            stage, sent = 'connect', 'not_sent'
    elif isinstance(error, requests.exceptions.ChunkedEncodingError):
        kind = 'incomplete'
    else:
        kind = 'disconnected'
    if isinstance(error, requests.ConnectTimeout):
        stage, sent = 'connect', 'not_sent'
    return CommunicationError(kind, stage, type(error).__name__, sent)


def request(session, method, uri, timeout, headers, body, verify):
    response = None
    result = HTTP(uri=uri, evidence_ids=[], headers=[])
    try:
        options = dict(headers=headers, verify=verify, timeout=timeout, stream=True, allow_redirects=False)
        if body is not None:
            options['json'] = body
        response = getattr(session, method)(uri, **options)
        result.status_code = response.status_code
        raw = getattr(getattr(response, 'raw', None), '_original_response', None)
        headers = getattr(getattr(response, 'raw', None), 'headers', response.headers)
        fields = raw.msg.raw_items() if raw is not None else headers.items()
        result.headers = [[k, v] for k, v in fields]
        result.content = b''
        if hasattr(response, 'iter_content'):
            data = bytearray()
            try:
                for chunk in response.iter_content(16384):
                    data.extend(chunk)
            finally:
                result.content = bytes(data)
        else:
            result.content = response.content if hasattr(response, 'content') else response.text.encode()
        result.complete = True
    except (requests.RequestException, OSError) as exc:
        result.error = failure(exc, 'body' if response is not None else 'request',
                               'sent' if response is not None else 'unknown')
    finally:
        if response is not None and hasattr(response, 'close'):
            response.close()
    return result


def ipmi_fields(result, raw):
    for name in ('stderr', 'stdout'):
        value = getattr(result, name)
        match = re.search(r'(?i)\b(?:rsp|completion code)\s*[:=]\s*0x([0-9a-f]{2})\b', value or '')
        if match:
            result.completion_code = int(match[1], 16)
            result.code_source = 'ipmitool.' + name
            break
    if raw and result.stdout and re.fullmatch(r'(?:\s*[0-9a-fA-F]{2}\s*)+', result.stdout):
        result.data = list(bytes.fromhex(result.stdout))
    return result


class Connections:
    def __init__(self, environment, stack):
        self.env, self.stack = environment, stack
        self.sessions = {}
        self.clients = {}

    def http(self, name, route, method, uri, auth, headers, timeout, body):
        # Explicit login/logout tests may pass their own headers. No managed cookies in that mode.
        key = (name, route.origin, auth)
        if key not in self.sessions:
            session = self.stack.enter_context(requests.Session())
            session.trust_env = False
            session.auth = route._auth if auth == 'managed' else None
            self.sessions[key] = session
        session = self.sessions[key]
        if auth != 'managed' and hasattr(session, 'cookies'):
            session.cookies.clear()
        return request(session, method, uri, timeout, headers, body,
                       True if auth == 'none' else route._verify)

    def remote(self, route, method, command, timeout, result):
        from task_environment import normalize
        settings = normalize(self.env)
        console = method in ('console', 'dut_console') or (method == 'kcs' and settings['cs_host'])
        if route not in self.clients:
            try:
                if console:
                    from console_helper import ConsoleClient
                    client = ConsoleClient(self.env)
                    self.stack.callback(client.close)
                    client.connect()
                else:
                    from dut_sources import Linux
                    client = Linux(settings).client
                    self.stack.callback(client.close)
                self.clients[route] = client
            except Exception as exc:
                raise Interrupted(f'{route}: connection failed ({type(exc).__name__}). Retry.') from None
        client = self.clients[route]
        if console:
            result.combined = True
            result.stdout = client.exec_command(command, timeout=timeout)
        else:
            from concurrent.futures import ThreadPoolExecutor
            stdin, out, err = client.exec_command(command, timeout=timeout)
            stdin.close()
            try:
                with ThreadPoolExecutor(2) as pool:
                    a, b = pool.submit(out.read), pool.submit(err.read)
                    result.stdout = a.result().decode(errors='replace')
                    result.stderr = b.result().decode(errors='replace')
                if out.channel.exit_status_ready():
                    code = out.channel.recv_exit_status()
                    result.returncode = code if code != -1 else None
                if result.returncode is None:
                    result.error = CommunicationError('incomplete', 'exit', 'Missing exit status', 'sent')
            finally:
                out.channel.close()

    def process(self, kind, route, spec, command, timeout):
        result = TYPES[kind](evidence_ids=[])
        method = spec['method']
        try:
            if kind == 'shell':
                self.remote(route, method, command, timeout, result)
            elif method == 'kcs':
                self.remote(route, method, shlex.join(['ipmitool', *command]), timeout, result)
            else:
                from task_environment import normalize
                cfg = normalize(self.env)
                index = int(spec.get('lan_port', 'port1').split('port')[-1])-1
                host = cfg['lan_ports'][index]['ip']
                host = urlsplit(host).hostname if '://' in host else host
                args = ['ipmitool', '-I', 'lanplus', '-H', host, '-U', cfg['username'], '-E', '-R', '0', *command]
                p = subprocess.run(args, env=dict(os.environ, IPMI_PASSWORD=cfg['password']),
                                   capture_output=True, timeout=timeout, text=True, errors='replace')
                result.stdout, result.stderr, result.returncode = p.stdout, p.stderr, p.returncode
        except FileNotFoundError:
            raise PlatformError('Required command tool unavailable') from None
        except (OSError, subprocess.TimeoutExpired, EOFError) as exc:
            result.error = failure(exc, 'command')
            for name in ('stdout', 'stderr'):
                value = getattr(exc, name, None)
                if value is not None:
                    setattr(result, name, value.decode(errors='replace') if isinstance(value, bytes) else value)
        if kind == 'ipmi':
            return ipmi_fields(result, command[0] == 'raw')
        return result
