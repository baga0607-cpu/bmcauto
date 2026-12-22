import subprocess
from case_events import mask, secrets
from datetime import datetime
from taipei_time import TAIPEI, format_timestamp

from console_helper import ConsoleClient


class IpmiResponse:
    def __init__(self, stdout, stderr, returncode, data=None):
        self.stdout = stdout
        self.stderr = stderr
        self.returncode = returncode
        self.data = data
        self.completion_code = None
        self.dict = {
            "stdout": stdout, 
            "stderr": stderr, 
            "returncode": returncode, 
            "data": self.data,
            "completion_code": self.completion_code
        }


class WebLoggingRedfishClient:
    """API 透明代理：
    - 摘要與完整 response 共用 Test log，並推送 SSE
    - 完整 Response Body 直接寫入同一檔案，不經過 stdout
    """
    def __init__(self, client, api_file=None, msg_queue=None, environment=None):
        self._environment = environment or {}
        self._c       = client
        self._api_f   = api_file
        self._mq      = msg_queue   # SSE 佇列，用來推送完整 api_body 事件
        self._console_client = None

    def _get_console_client(self):
        if self._console_client is None:
            config = self._environment
            cs = config.get("console_server", {})
            if cs.get("host"):
                print("  [Console] Console Server configured; establishing connection...")
                self._console_client = ConsoleClient(config)
                self._console_client.connect()
                print("  [Console] Connected to Console Server.")
        return self._console_client

    def run_ipmitool(self, command_args, interface_options=None, ipmitool_args=None, **kwargs):
        """Legacy client entry. Keep console text distinct from a process exit code."""
        import shlex
        from case_transport import IPMI, ipmi_fields, failure
        args = interface_options or {}
        flags = ipmitool_args if ipmitool_args is not None else args.get('ipmitool_args', [])
        remote = self._environment.get('console_server', {}).get('host') and args.get('type') in ('kcs','serial')
        cmd = ['ipmitool', *([] if remote and args.get('type') == 'kcs' else flags), *command_args]
        result = IPMI(evidence_ids=[], combined=bool(remote))
        try:
            if remote:
                result.stdout = self._get_console_client().exec_command(shlex.join(cmd))
            else:
                proc = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
                result.stdout, result.stderr, result.returncode = proc.stdout, proc.stderr, proc.returncode
        except (OSError, subprocess.TimeoutExpired, EOFError) as exc:
            result.error = failure(exc, 'command')
        ipmi_fields(result, command_args[0] == 'raw')
        self._log('IPMI', shlex.join(cmd), result.returncode, vars(result) | {
            'error': vars(result.error) if result.error else None})
        return vars(result)

    def raw(self, netfn, command, data=None, interface_options=None, ipmitool_args=None, **kwargs):
        from case_transport import IPMI
        args = ['raw', *[f'0x{v:02X}' for v in (netfn, command, *(data or []))]]
        return IPMI(**self.run_ipmitool(args, interface_options, ipmitool_args, **kwargs))

    def _log(self, method, uri, status, resp_dict=None):
        private = secrets(self._environment)
        uri, resp_dict = mask(uri, private), mask(resp_dict, private)
        now_str = format_timestamp(datetime.now(TAIPEI))
        icon = ""
        
        # 摘要行：透過 stdout 到 SSE + Test log
        print(f"  [API][{method:<6}] {uri} -> {status} {icon}")
        
        # 嘗試從 resp_dict 或 response 對象中提取 body
        body_to_log = resp_dict
        if not body_to_log:
            # 如果傳進來的是 None，嘗試從 context 獲取 (這取決於呼叫者，但這裡維持原樣)
            pass

        # 完整 body：直接寫入 Test log (只有首行帶時間戳記，Body 維持純淨縮排)
        if self._api_f:
            self._api_f.write(f"{now_str} - DEBUG - [{method:<6}] {uri} -> {status} {icon}\n")
            if body_to_log:
                import json as _json
                try:
                    body_str = _json.dumps(body_to_log, indent=2, ensure_ascii=False)
                    for line in body_str.splitlines():
                        self._api_f.write(f"  {line}\n")
                except:
                    self._api_f.write(f"  [Error serialization body]\n")
            self._api_f.write("\n")
            self._api_f.flush()
        # Push the full response body to SSE for task-side api_body events.
        if self._mq is not None:
            import json as _json
            header_line = f"{now_str} - DEBUG - [{method:<6}] {uri} -> {status} {icon}"
            body_lines = []
            if body_to_log:
                try:
                    body_str = _json.dumps(body_to_log, indent=2, ensure_ascii=False)
                    body_lines = [f"  {l}" for l in body_str.splitlines()]
                except:
                    body_lines = ["  [Error serialization body]"]
            full_text = "\n".join([header_line] + body_lines)
            self._mq.put({"type": "api_body", "text": full_text})

    def get(self, uri, **kw):
        r = self._c.get(uri, **kw)
        # 優先嘗試 .dict, 其次 .obj (有些版本 redfish 使用 .obj)
        body = getattr(r, "dict", None) or getattr(r, "obj", None)
        self._log("GET", uri, getattr(r, "status", "?"), body)
        return r

    def post(self, uri, **kw):
        r = self._c.post(uri, **kw)
        body = getattr(r, "dict", None) or getattr(r, "obj", None)
        self._log("POST", uri, getattr(r, "status", "?"), body)
        return r

    def patch(self, uri, **kw):
        r = self._c.patch(uri, **kw)
        body = getattr(r, "dict", None) or getattr(r, "obj", None)
        self._log("PATCH", uri, getattr(r, "status", "?"), body)
        return r

    def put(self, uri, **kw):
        r = self._c.put(uri, **kw)
        body = getattr(r, "dict", None) or getattr(r, "obj", None)
        self._log("PUT", uri, getattr(r, "status", "?"), body)
        return r

    def delete(self, uri, **kw):
        r = self._c.delete(uri, **kw)
        body = getattr(r, "dict", None) or getattr(r, "obj", None)
        self._log("DELETE", uri, getattr(r, "status", "?"), body)
        return r

    def head(self, uri, **kw):
        r = self._c.head(uri, **kw)
        body = getattr(r, "dict", None) or getattr(r, "obj", None)
        self._log("HEAD", uri, getattr(r, "status", "?"), body)
        return r

    def login(self, **kw): return self._c.login(**kw)
    def logout(self):
        if self._console_client:
            try:
                print("  [Console] Closing Console Server connection...")
                self._console_client.close()
            except Exception:
                pass
            self._console_client = None
        return self._c.logout()
