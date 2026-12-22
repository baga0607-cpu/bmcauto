TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:16.122551+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.6",
        "DSP0266 v1.25.0 section 6.7 Table 4",
        "DSP0266 v1.25.0 section 7.2.3 (ServiceRoot)",
        "DSP0266 v1.25.0 section 9.6.2 (resource identity)",
        "DSP0266 v1.25.0 section 9.6.3 (resource type)"
    ],
    "created_at": "2026-10-19T09:23:29.401576+08:00",
    "name": "RF-01-002 Service Root Endpoint",
    "description": "Verify that /redfish/v1/ returns a ServiceRoot JSON object with the expected resource URI. Record RedfishVersion if present, without evaluating its value.",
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
    "test_method": [
        {
            "step_number": 1,
            "route": "bmc_redfish",
            "step": "GET /redfish/v1/ and follow at most five same-origin 301, 302, 307 or 308 redirects. Check the final response.",
            "checkpoints": {
                "http_status": {
                    "expected": "Verify that the final response status is HTTP 200.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 2,
            "step": "Parse the final response body as JSON.",
            "checkpoints": {
                "json_parseable": {
                    "expected": "Verify that the response body can be parsed as JSON.",
                    "target_required": False
                },
                "top_level_object": {
                    "expected": "Verify that the top-level JSON value is an object.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
            "step": "Read the `@odata.type` property from the JSON object.",
            "checkpoints": {
                "odata_type_is_string": {
                    "expected": "Verify that the `@odata.type` property exists and its value is a string.",
                    "target_required": False
                },
                "service_root_type_format": {
                    "expected": "Verify that @odata.type matches either accepted form:\n- #ServiceRoot.v<major>_<minor>_<errata>.ServiceRoot\n- #ServiceRoot.ServiceRoot\n\nIn the versioned form, each version component must contain one or more digits.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 4,
            "step": "Read the `@odata.id` property from the JSON object.",
            "checkpoints": {
                "odata_id_is_string": {
                    "expected": "Verify that the `@odata.id` property exists and its value is a string.",
                    "target_required": False
                },
                "service_root_uri_exact": {
                    "expected": "Verify that the value equals `/redfish/v1/` exactly, including the trailing slash.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 5,
            "step": "Read the `RedfishVersion` property if present. Record the `RedfishVersion` value, or record \"Not present\" if the property is absent."
        }
    ],
    "automation": "automatic",
    "parameters": {},
    "modify_from": "2026-12-21T14:58:27.605022+08:00",
    "change_summary": [
        "Use explicit Step outcomes, checkpoint completion and replayable evidence. Rerun to verify coverage."
    ]
}

import json
import math
import re

ENDPOINT = "/redfish/v1/"

def _safe(value):
    """Keep observations JSON-compatible without changing their judgement."""
    if isinstance(value, float) and not math.isfinite(value):
        return repr(value)
    if isinstance(value, dict):
        return {key: _safe(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_safe(item) for item in value]
    return value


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
        step.checkpoint("http_status").not_executed(reason)
        step.outcome("Failure", reason=reason, note="The final response cannot be evaluated.")
        ctx.block(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"final_uri": response.uri, "status": status})
    _check(step, "http_status", status == 200, status, "Expected HTTP 200.", evidence, expected=200)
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
        _check(step, "json_parseable", False, "Parse failed", reason, evidence)
        step.checkpoint("top_level_object").not_executed(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"top_level_type": type(body).__name__})
    _check(step, "json_parseable", True, "Parsed", "Invalid JSON.", evidence)
    _check(step, "top_level_object", isinstance(body, dict), type(body).__name__,
           "Expected a JSON object.", evidence, expected="JSON object")
    step.finish()
    if not isinstance(body, dict):
        ctx.not_executed_remaining("Expected a JSON object.")
        return

    step = ctx.step(3)
    step.start()
    present = "@odata.type" in body
    value = _safe(body.get("@odata.type"))
    reason = "@odata.type is not a string." if present else "@odata.type is missing."
    _check(step, "odata_type_is_string", isinstance(value, str), value if present else "<missing>", reason, evidence)
    if isinstance(value, str):
        valid = bool(re.fullmatch(r"#ServiceRoot(?:\.v[0-9]+_[0-9]+_[0-9]+)?\.ServiceRoot", value))
        _check(step, "service_root_type_format", valid, value,
               "The @odata.type value does not match either accepted ServiceRoot type format.", evidence)
    else:
        step.checkpoint("service_root_type_format").not_executed(reason)
    step.outcome("Success", actual={"present": present, "value": value})
    step.finish()

    step = ctx.step(4)
    step.start()
    present = "@odata.id" in body
    value = _safe(body.get("@odata.id"))
    reason = "@odata.id is not a string." if present else "@odata.id is missing."
    _check(step, "odata_id_is_string", isinstance(value, str), value if present else "<missing>", reason, evidence)
    if isinstance(value, str):
        valid = value == ENDPOINT
        _check(step, "service_root_uri_exact", valid, value,
               "The @odata.id value must equal /redfish/v1/ exactly, including the trailing slash.", evidence)
    else:
        step.checkpoint("service_root_uri_exact").not_executed(reason)
    step.outcome("Success", actual={"present": present, "value": value})
    step.finish()

    step = ctx.step(5)
    step.start()
    present = "RedfishVersion" in body
    step.record({"present": present, "value": _safe(body.get("RedfishVersion"))})
    step.outcome("Success", actual={"present": present})
    step.finish()
