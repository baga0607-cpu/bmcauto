"""Run one Plan case. The web server retains Task admission and evidence ownership."""
import builtins
import json
import os
import sys
from contextlib import redirect_stdout
from types import SimpleNamespace

from case_log import CaseLog, PrintLogWriter


def run_worker(config, emit, receive):
    import case_recovery
    import redfish
    import single_case as sc
    import urllib3
    from case_client import WebLoggingRedfishClient

    environment = config['environment']
    conf = environment.get('redfish', {})
    settings = config['settings']
    name = config['name']
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

    def persist(payload):
        emit(dict(type='persist',payload=payload))
        if receive() is not True:
            raise case_recovery.Interrupted('Recovery record not acknowledged.')

    if 'cleanup' in config:
        from pathlib import Path
        from case_events import mask, secrets
        # Structured tool evidence goes to the safety journal, outside the closed Case log.
        context = dict(environment, log=None, case_settings=settings, _cleanup=config['cleanup'],
                       _attachments=Path(config['log_path']).parent / 'attachments')
        try:
            state, reason = sc.execute_script(config['root'], config['module'], None, context,
                                             snapshot=config['snapshot'], recovery=([], persist))
            return state, reason
        except Exception as exc:
            return 'Blocked', mask(type(exc).__name__ + ': ' + str(exc), secrets(context))

    def prompt(text=''):
        emit({'type': 'input_required', 'text': mask(text)})
        value = receive()
        emit({'type': 'input_resolved'})
        return value

    with open(config['log_path'], 'a', encoding='utf-8') as output:
        from case_events import secrets, mask
        from pathlib import Path
        import ast
        private = secrets(environment) | secrets(settings)
        writer = PrintLogWriter(output, emit)
        writer.private = private
        log = CaseLog(output, emit)
        log.private = private
        log.section('Platform connection')
        original_input = builtins.input
        clients = {}
        client = None
        reason = 'Execution finished'
        verdict = None
        with redirect_stdout(writer):
            builtins.input = prompt
            try:
                meta = config.get('metadata', {})
                if 'snapshot' in config:
                    source = config['snapshot']
                else:
                    root = Path(config['root']).resolve()
                    path = root.joinpath(*config['module'].split('.')).with_suffix('.py').resolve()
                    if not path.is_relative_to(root):
                        raise ValueError('Invalid Case path')
                    source = path.read_text(encoding='utf-8')
                    meta = sc.metadata(source)
                tree = ast.parse(source)
                # Only pre-P5 sources that still invoke ctx.client need a legacy SDK.
                legacy = not case_recovery.explicit(meta, tree)
                routes = {}
                if legacy and not meta.get('command_routes'):
                    routes[None] = conf.get('host', '')
                elif legacy:
                    for key, spec in meta['command_routes'].items():
                        if spec.get('method') == 'redfish':
                            route = case_recovery.RedfishRoute(dict(environment, log=log), spec)
                            routes[key] = route.host

                class DeferredSDK:
                    def __init__(self, host):
                        self.host = host

                    def __getattr__(self, attr):
                        host = self.host
                        if host not in clients:
                            try:
                                raw = redfish.redfish_client(base_url=host, username=conf['username'],
                                    password=conf['password'], default_prefix='/redfish/v1',
                                    cafile=True if conf.get('verify_ssl') else None, timeout=15, max_retry=0)
                                raw.login(auth='basic')
                                clients[host] = WebLoggingRedfishClient(raw, api_file=output,
                                    msg_queue=SimpleNamespace(put=emit), environment=environment)
                            except Exception:
                                raise case_recovery.Interrupted('Redfish connection or authentication failed. Retry.') from None
                        return getattr(clients[host], attr)

                adapters = {key: DeferredSDK(host) for key, host in routes.items()}
                client = next(iter(adapters.values()), None)
                context = dict(environment, _session_id=config['session_id'], _tc_status='PASS',
                               log=log, case_settings=settings,
                               _attachments=Path(config['log_path']).parent / 'attachments',
                               _case_scope=config.get('case_scope'))
                emit({'type': 'case_start', 'case_name': name})
                try:
                    if 'snapshot' in config:
                        context['_redfish_routes'] = adapters
                        context['_managed'] = True
                        sc.execute_script(config['root'], config['module'], client, context,
                                          snapshot=config['snapshot'], recovery=(config['history'],persist))
                    else:
                        sc.execute_script(config['root'], config['module'], client, context)
                    if context.get('_deferred'):
                        reason = 'Awaiting Cleanup'
                    if context.get('_explicit'):
                        emit(dict(type='case_summary', summary=context['case_result'], deferred=context.get('_deferred',False)))
                    verdict = {'ERROR':'ERROR', 'PASS':'PASS', 'BLOCK':'BLOCK', 'CP':'C-PASS', 'C-PASS':'C-PASS'}.get(context.get('_tc_status'), 'FAIL')
                    if not context.get('_deferred'):
                        emit({'type': 'case_done', 'case_name': name, 'result': verdict})
                except case_recovery.Interrupted as error:
                    reason=mask(str(error), private)
                    emit(dict(type='error',text=reason))
                    return 'interrupted', None
                except Exception as error:
                    verdict = 'FAIL' if context.get('case_result', {}).get('status') == 'Fail' else 'ERROR'
                    reason = mask(str(error), private)
                    emit({'type': 'case_done', 'case_name': name, 'result': verdict, 'error': reason})
                emit({'type': 'done', 'text': 'Test Case execution finished.'})
                return 'done', verdict
            except Exception as error:
                if 'snapshot' in config:
                    reason=mask(str(error), private) if isinstance(error,case_recovery.Interrupted) else 'Redfish connection or authentication failed. Check Connection and Retry.'
                    emit(dict(type='error',text=reason))
                    return 'interrupted', None
                reason = f'[FAIL] Connection failed: {error}'
                emit({'type': 'error', 'text': reason})
                return 'error', None
            finally:
                try:
                    for connection in clients.values():
                        try:
                            print('  [Console] Logging out and closing connections...')
                            connection.logout()
                        except Exception:
                            pass
                finally:
                    builtins.input = original_input
                    writer.flush()
                    fallback = 'Interrupted' if 'snapshot' in config and verdict is None else 'Fail'
                    if locals().get('context', {}).get('_deferred'):
                        log.section('Awaiting Cleanup')
                    else:
                        log.finish({'ERROR':'Error','PASS':'Pass','BLOCK':'Block','CP':'C-PASS','C-PASS':'C-PASS'}.get(verdict,fallback), reason)


if __name__ == '__main__':
    config = json.loads(sys.stdin.buffer.readline())
    if 'job_name' in config:
        from case_process import WindowsJob
        job = WindowsJob(config['job_name'], False)
        try:
            job.join_current_process()
        finally:
            job.close()
    # Reserve a non-inheritable protocol pipe. Native tools and case subprocesses
    # may write to stdout without corrupting the supervisor's event stream.
    output = os.fdopen(os.dup(sys.stdout.fileno()), 'wb', buffering=0)
    os.dup2(sys.stderr.fileno(), sys.stdout.fileno())
    if os.name == 'nt':
        import ctypes
        import msvcrt
        from ctypes import wintypes
        set_handle = ctypes.windll.kernel32.SetStdHandle
        set_handle.argtypes = [wintypes.DWORD, wintypes.HANDLE]
        set_handle(-11 & 0xffffffff, msvcrt.get_osfhandle(sys.stdout.fileno()))
    output.write(b'{"type":"worker_ready"}\n')
    if sys.stdin.buffer.readline() != b'true\n':
        sys.exit(1)
    sys.path.insert(0, config['root'])
    sys.path.append(config['framework_root'])

    def emit(event):
        output.write((json.dumps(event) + '\n').encode('ascii'))
        output.flush()

    state, verdict = run_worker(config, emit, lambda: json.loads(sys.stdin.buffer.readline()))
    emit({'type': 'worker_exit', 'state': state, 'verdict': verdict})
