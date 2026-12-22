TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:16.189590+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.7 Table 5 (/redfish/ alias)",
        "DSP0266 v1.25.0 section 6.6 (version discovery)."
    ],
    "created_at": "2026-10-30T13:45:01.857118+08:00",
    "name": "RF-01-007 Version Discovery URI Alias",
    "description": "GET /redfish/ and verify direct version discovery or redirection to /redfish.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Send GET /redfish/ and follow supported same-origin redirects.",
            "route": "bmc_redfish",
            "checkpoints": {
                "final_http_status": {
                    "expected": "Verify that the final HTTP status is 200.",
                    "target_required": False
                },
                "version_discovery_alias_resolution": {
                    "expected": "Verify either accepted behavior:\n- /redfish/ returns the response directly.\n- After redirection, the final URI path is /redfish.",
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
            "step": "Read the v1 property.",
            "checkpoints": {
                "v1_property_exists": {
                    "expected": "Verify that v1 is present.",
                    "target_required": False
                },
                "v1_is_a_string": {
                    "expected": "Verify that v1 is a string.",
                    "target_required": False
                },
                "v1_mapping": {
                    "expected": "Verify that v1 is exactly /redfish/v1/.",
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
from urllib.parse import urljoin, urlsplit

ENDPOINT = "/redfish/"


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
        step.checkpoint("version_discovery_alias_resolution").not_executed(reason)
        step.outcome("Failure", reason=reason, note="The final response cannot be evaluated.")
        ctx.block(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"final_uri": response.uri, "status": status})
    _check(step, "final_http_status", status == 200, status, "Expected HTTP 200.", evidence, expected=200)
    alias_ok = len(evidence) == 1 or urlsplit(response.uri).path == "/redfish"
    _check(step, "version_discovery_alias_resolution", alias_ok, response.uri,
           "Expected a direct response or a redirect to /redfish.", evidence)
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
    present = "v1" in body
    value = body.get("v1")
    _check(step, "v1_property_exists", present, present, "The v1 property is missing.", evidence)
    if present:
        _check(step, "v1_is_a_string", isinstance(value, str), type(value).__name__, "Expected a string.", evidence)
    else:
        step.checkpoint("v1_is_a_string").not_executed("The v1 property is missing.")
    if isinstance(value, str):
        _check(step, "v1_mapping", value == "/redfish/v1/", value, "Expected /redfish/v1/.", evidence,
               expected="/redfish/v1/")
    else:
        step.checkpoint("v1_mapping").not_executed("No v1 string is available.")
    step.outcome("Success")
    step.finish()
