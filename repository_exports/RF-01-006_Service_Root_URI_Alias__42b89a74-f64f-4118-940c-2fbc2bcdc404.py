TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:16.177554+08:00",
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
                    "expected": "Verify that the final HTTP status is 200.",
                    "target_required": False
                },
                "service_root_alias_resolution": {
                    "expected": "Verify either accepted behavior:\n- /redfish/v1 returns the response directly.\n- After redirection, the final URI path is /redfish/v1/.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 2,
            "step": "Parse the response body as JSON.",
            "checkpoints": {
                "valid_json": {
                    "expected": "Verify that the response body can be parsed as JSON.",
                    "target_required": False
                },
                "top_level_json_object": {
                    "expected": "Verify that the top-level JSON value is an object.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
            "step": "Read @odata.type, @odata.id and RedfishVersion from the ServiceRoot. Record RedfishVersion when present, without judging its value.",
            "checkpoints": {
                "serviceroot_type": {
                    "expected": "Verify that @odata.type is a string matching either accepted form:\n- #ServiceRoot.v<major>_<minor>_<errata>.ServiceRoot\n- #ServiceRoot.ServiceRoot\n\nEach version component must contain one or more digits. No specific schema version is required.",
                    "target_required": False
                },
                "serviceroot_uri": {
                    "expected": "Verify that @odata.id is exactly /redfish/v1/.",
                    "target_required": False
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
    },
    "modify_from": "2026-12-21T14:48:02.213923+08:00",
    "change_summary": [
        "Use explicit Step outcomes, checkpoint completion and replayable evidence. Rerun to verify coverage."
    ]
}

import json
import re
from urllib.parse import urljoin, urlsplit

ENDPOINT = "/redfish/v1"


def _check(step, key, valid, actual, reason, evidence=(), **fields):
    cp = step.checkpoint(key)
    cp.start()
    if valid:
        cp.observe("PASS", actual=actual, evidence_ids=evidence, **fields)
    else:
        cp.observe("FAIL", actual=actual, reason=reason, evidence_ids=evidence, **fields)
    cp.finish()


def run(ctx):
    step = ctx.step(1)
    step.start()
    response = step.redfish.get(ENDPOINT, redirects="same_origin", timeout=15,
                                headers={"Accept": "application/json"})
    status = response.status_code
    evidence = response.evidence_ids
    if status is None or (response.error and response.error.stage == "redirect"):
        reason = (f"{response.error.kind} during {response.error.stage}."
                  if response.error else "No HTTP status was received.")
        step.checkpoint("final_http_status").not_executed(reason)
        step.checkpoint("service_root_alias_resolution").not_executed(reason)
        step.outcome("Failure", reason=reason, note="The final response cannot be evaluated.")
        ctx.block(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"final_uri": response.uri, "status": status})
    _check(step, "final_http_status", status == 200, status, "Expected HTTP 200.", evidence, expected=200)
    alias_ok = len(evidence) == 1 or urlsplit(response.uri).path == "/redfish/v1/"
    _check(step, "service_root_alias_resolution", alias_ok, response.uri,
           "Expected a direct response or a redirect to /redfish/v1/.", evidence)
    step.finish()
    if status != 200:
        ctx.not_executed_remaining(f"Expected HTTP 200, received {status}.")
        return
    if response.error is not None or not response.complete:
        reason = "Incomplete response body. Document checks require a complete response."
        ctx.block(reason)
        ctx.not_executed_remaining(reason)
        return

    step = ctx.step(2)
    step.start()
    try:
        body = response.json()
    except ValueError:
        reason = "Response body cannot be parsed as JSON."
        step.outcome("Failure", reason=reason, note="Cannot inspect the document object or its properties.")
        _check(step, "valid_json", False, "Parse failed", reason, evidence)
        step.checkpoint("top_level_json_object").not_executed(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"top_level_type": type(body).__name__})
    _check(step, "valid_json", True, "Parsed", "Invalid JSON.", evidence)
    _check(step, "top_level_json_object", isinstance(body, dict), type(body).__name__,
           "Expected a JSON object.", evidence, expected="JSON object")
    step.finish()
    if not isinstance(body, dict):
        ctx.not_executed_remaining("Expected a JSON object.")
        return

    step = ctx.step(3)
    step.start()
    kind = body.get("@odata.type")
    valid = isinstance(kind, str) and bool(re.fullmatch(r"#ServiceRoot(?:\.v[0-9]+_[0-9]+_[0-9]+)?\.ServiceRoot", kind))
    _check(step, "serviceroot_type", valid, kind, "Expected ServiceRoot type.", evidence)
    _check(step, "serviceroot_uri", body.get("@odata.id") == "/redfish/v1/", body.get("@odata.id"),
           "Expected /redfish/v1/.", evidence)
    step.outcome("Success")
    step.finish()
