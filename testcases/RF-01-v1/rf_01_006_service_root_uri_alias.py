TEST_CASE = {
    "modified_at": "2026-12-07T14:15:13.126721+08:00",
    "modify_from": "2026-12-07T09:48:52.706881+08:00",
    "change_summary": ["Remove the estimated test duration from case metadata."],
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.7 Table 5 (/redfish/v1 alias)",
        "DSP0266 v1.25.0 section 6.6 (ServiceRoot)",
        "DSP0266 v1.25.0 section 7.2.3 (ServiceRoot)",
        "DSP0266 v1.25.0 section 9.6.2 (identity/type).",
        "DSP0266 v1.25.0 section 9.6.3 (identity/type)."
    ],
    "created_at": "2026-10-19T15:42:16.950028+08:00",
    "name": "RF-01-006 Service Root URI Alias",
    "description": "GET /redfish/v1 without a trailing slash and verify direct ServiceRoot delivery or redirection to /redfish/v1/. Record RedfishVersion without checking its expected value.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Send GET /redfish/v1 and follow supported same-origin redirects.",
            "route": "bmc_redfish",
            "checkpoints": {
                "final_http_status": {
                    "expected": "Verify that the final HTTP status is 200."
                },
                "service_root_alias_resolution": {
                    "expected": "Verify either accepted behavior:\n- /redfish/v1 returns the response directly.\n- After redirection, the final URI path is /redfish/v1/."
                }
            }
        },
        {
            "step_number": 2,
            "step": "Parse the response body as JSON.",
            "checkpoints": {
                "valid_json": {
                    "expected": "Verify that the response body can be parsed as JSON."
                },
                "top_level_json_object": {
                    "expected": "Verify that the top-level JSON value is an object."
                }
            }
        },
        {
            "step_number": 3,
            "step": "Read @odata.type, @odata.id and RedfishVersion from the ServiceRoot. Record RedfishVersion when present, without judging its value.",
            "checkpoints": {
                "serviceroot_type": {
                    "expected": "Verify that @odata.type is a string matching either accepted form:\n- #ServiceRoot.v<major>_<minor>_<errata>.ServiceRoot\n- #ServiceRoot.ServiceRoot\n\nEach version component must contain one or more digits. No specific schema version is required."
                },
                "serviceroot_uri": {
                    "expected": "Verify that @odata.id is exactly /redfish/v1/."
                }
            }
        }
    ],
    "automation": "automatic",
    "parameters": {},
    "command_routes": {
        "bmc_redfish": {
            "from": "bmcagent",
            "to": "bmc",
            "method": "redfish",
            "lan_port": "task.bmc.lan_ports.port1",
            "username": "task.bmc.username",
            "password": "task.bmc.password"
        }
    }
}

import json
import re
from urllib.parse import urljoin, urlsplit
from contextlib import ExitStack


class CaseFailure(AssertionError):
    """Non-program failure with an actionable reason."""


_CHECKS = [('Final\\ HTTP\\ status', 'final_http_status'),
 ('Service\\ Root\\ alias\\ resolution', 'service_root_alias_resolution'),
 ('Valid\\ JSON', 'valid_json'),
 ('Top\\-level\\ JSON\\ object', 'top_level_json_object'),
 ('ServiceRoot\\ type', 'serviceroot_type'),
 ('ServiceRoot\\ URI', 'serviceroot_uri')]

class _Steps:
    def __init__(self, ctx, stack):
        self.ctx = ctx
        self.stack = stack
        self.number = None
        self.step = None
        self.seen = set()
        self.visited = set()
        self.failed = False

    def begin_step(self, number):
        if self.number != number:
            self.stack.close()
            self.step = self.stack.enter_context(self.ctx.step(number))
            self.number = number
            self.visited.add(number)

    def checkpoint(self, key, judgement, **detail):
        self.seen.add(key)
        self.failed |= judgement == "FAIL"
        self.step.checkpoint(key, judgement=judgement, **detail)

    def get(self, uri, *, headers, auth=None):
        options = {"headers": headers, "timeout": 15}
        if auth:
            options["auth"] = auth
        return self.step.redfish.get(uri, **options)

    def finish(self, status, reason, observations):
        for item in TEST_CASE["test_method"]:
            number = item["step_number"]
            if number not in self.visited and hasattr(self.ctx, "skip_step"):
                judgement = "Skip" if status == "C-PASS" else "Not executed"
                self.ctx.skip_step(number, judgement, reason)
                continue
            for key in item.get("checkpoints", {}):
                if key in self.seen:
                    continue
                self.begin_step(number)
                applicable = status not in ("Pass", "C-PASS")
                self.checkpoint(key, "Not executed" if applicable else "Skip",
                                reason=reason if applicable or status == "C-PASS" else "No applicable item was observed.")
        if 'RedfishVersion' in observations:
            self.begin_step(3)
            self.step.record(observations['RedfishVersion'])
        if status == "Error":
            raise RuntimeError(reason)
        if status == "Fail" and not self.failed:
            raise CaseFailure(reason)
        if status == "Block":
            self.ctx.block(reason)
        return observations

    def check(self, label, passed, **detail):
        key = next(key for pattern, key in _CHECKS if re.fullmatch(pattern, label))
        number = next(item["step_number"] for item in TEST_CASE["test_method"] if key in item.get("checkpoints", {}))
        self.begin_step(number)
        status = detail.pop("judgement", None) or ("C-PASS" if passed and detail.get("note") else "PASS" if passed else "FAIL")
        detail = {name: value for name, value in detail.items() if value is not None}
        detail["actual"] = {"source": label, "value": detail.get("actual", passed)}
        if status == "FAIL" and not detail.get("reason"):
            detail["reason"] = f"{label} did not meet the declared expectation."
        if status == "FAIL" and label in ("Valid JSON", "Valid XML", "Valid YAML", "XML parser safety boundary"):
            if hasattr(self.step, "operation_result"):
                self.step.operation_result(failure=detail["reason"])
        self.checkpoint(key, status, **detail)


def _origin(url):
    value = urlsplit(url)
    return (value.scheme.lower(), value.hostname,
            value.port or (443 if value.scheme == "https" else 80))


def _evaluate(flow):

    observations = {}
    flow.begin_step(1)
    try:
        host = flow.ctx.route_origin('bmc_redfish')
        parsed = urlsplit(host) if isinstance(host, str) else None
        valid = parsed is not None and parsed.scheme in ('http', 'https') and bool(parsed.hostname)
        valid = valid and (not parsed.username) and (not parsed.password)
        origin = _origin(host) if valid else None
    except ValueError:
        valid = False
    if not valid:
        return flow.finish('Fail', 'Task BMC URL is missing or invalid', observations)
    try:
        import requests
    except ImportError:
        return flow.finish('Error', 'Required requests package is unavailable', observations)
    url = urljoin(host, '/redfish/v1')
    reason = None
    try:
        session = flow.get
        seen = set()
        for hop in range(6):
            if url in seen:
                reason = 'Redirect loop detected'
                break
            seen.add(url)
            response = session(url, headers={'Accept': 'application/json'})

            if response.status_code in (301, 302, 307, 308):
                location = response.headers.get('Location')
                if not location:
                    reason = 'Redirect response has no Location'
                    break
                try:
                    target = urljoin(url, location)
                    target_parts = urlsplit(target)
                    leaves_origin = target_parts.username or target_parts.password or _origin(target) != origin
                except ValueError:
                    reason = 'Redirect URL is invalid'
                    break
                if leaves_origin:
                    reason = 'Redirect leaves Task origin; credentials were not forwarded'
                    break
                if hop == 5:
                    reason = 'Redirect limit exceeded (5 redirects)'
                    break
                url = target
                continue
            flow.check('Final HTTP status', response.status_code == 200, expected=200, actual=response.status_code)
            if response.status_code != 200:
                reason = f'Expected HTTP status = 200; Received HTTP status = {response.status_code}'
                break
            alias_ok = hop == 0 or urlsplit(url).path == '/redfish/v1/'
            observations.update(initial_uri=urljoin(host, '/redfish/v1'), final_uri=url, redirect_count=hop)
            flow.check('Service Root alias resolution', alias_ok, expected='Direct response or redirect to /redfish/v1/', actual=url)
            if not alias_ok:
                reason = 'Alias redirect did not resolve to /redfish/v1/'
                break
            flow.begin_step(2)
            try:
                body = json.loads(response.text)
            except ValueError:
                flow.check('Valid JSON', False)
                reason = 'Response body is not valid JSON'
                break
            flow.check('Valid JSON', True)
            flow.check('Top-level JSON object', isinstance(body, dict), expected='object', actual=type(body).__name__)
            if not isinstance(body, dict):
                reason = 'Response body is not a JSON object'
                break
            flow.begin_step(3)
            if 'RedfishVersion' in body:
                observations['RedfishVersion'] = body['RedfishVersion']
            else:
                observations['RedfishVersion'] = 'Not present'
            resource_type = body.get('@odata.type')
            type_ok = isinstance(resource_type, str) and bool(re.fullmatch('#ServiceRoot(?:\\.v[0-9]+_[0-9]+_[0-9]+)?\\.ServiceRoot', resource_type))
            id_ok = body.get('@odata.id') == '/redfish/v1/'
            flow.check('ServiceRoot type', type_ok, expected='ServiceRoot (any Schema version)', actual=resource_type)
            flow.check('ServiceRoot URI', id_ok, expected='/redfish/v1/', actual=body.get('@odata.id'))
            if not type_ok:
                reason = f'Expected @odata.type = a type identifying ServiceRoot; Received @odata.type = {resource_type!r}'
            elif not id_ok:
                reason = f"Expected @odata.id = '/redfish/v1/'; Received @odata.id = {body.get('@odata.id')!r}"
            break
    except requests.RequestException as error:
        reason = f'HTTP request could not complete ({type(error).__name__})'
    except Exception as error:
        return flow.finish('Error', f'Unexpected program error ({type(error).__name__})', observations)
    return flow.finish('Fail' if reason else 'Pass', reason or "Service Root alias returned HTTP 200 with ServiceRoot type and @odata.id='/redfish/v1/'", observations)


def run(ctx):
    with ExitStack() as stack:
        return _evaluate(_Steps(ctx, stack))


def execute(client, context=None):
    from case_v1_context import run_case
    return run_case(TEST_CASE, run, context, CaseFailure,
                        [(3, 'Record RedfishVersion when present, without judging its value.')])
