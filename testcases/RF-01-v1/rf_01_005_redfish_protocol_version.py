TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:16.164517+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.6 (RedfishVersion format)."
    ],
    "created_at": "2026-10-19T11:32:23.623177+08:00",
    "name": "RF-01-005 Redfish Protocol Version",
    "description": "Verify that ServiceRoot RedfishVersion exactly matches the tester-provided protocol version.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Read the expected RedfishVersion from the Plan parameter, or ask the tester if it is blank.",
            "checkpoints": {
                "tester_supplied_expected_version": {
                    "expected": "Verify that a nonblank expected version string was supplied.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 2,
            "step": "Send GET /redfish/v1/ and follow supported same-origin redirects.",
            "route": "bmc_redfish",
            "checkpoints": {
                "final_http_status": {
                    "expected": "Verify that the final HTTP status is 200.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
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
            "step_number": 4,
            "step": "Read the RedfishVersion property.",
            "checkpoints": {
                "redfishversion_is_present": {
                    "expected": "Verify that RedfishVersion is present.",
                    "target_required": False
                },
                "redfishversion_format": {
                    "expected": "Verify that RedfishVersion uses the format major.minor.errata:\n- The value is a string.\n- It contains exactly three components separated by dots.\n- Each component contains one or more decimal digits.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 5,
            "step": "Compare RedfishVersion with the expected version without normalization.",
            "checkpoints": {
                "exact_redfishversion_match": {
                    "expected": "Verify that RedfishVersion exactly matches the tester-supplied version.\n\nProject acceptance policy:\n- Compare the strings without normalization.\n- The tester defines the expected version; DMTF does not prescribe that value.",
                    "target_required": False
                }
            }
        }
    ],
    "automation": "semi_automatic",
    "parameters": {
        "expected_redfish_version": {
            "type": "string",
            "default": "",
            "description": "The Redfish protocol version expected for this firmware.",
            "reference": "In the 1BMC release note, find 'Redfish Specification <version> alignment' and enter the version number."
        }
    },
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

ENDPOINT = "/redfish/v1/"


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
    expected = ctx.parameters.get("expected_redfish_version", "")
    if not expected.strip():
        field = TEST_CASE["parameters"]["expected_redfish_version"]
        expected = ctx.input(f"Expected Redfish Version\n{field['description']}\n{field['reference']}\n")
    if not expected.strip():
        reason = "Expected Redfish version was not supplied."
        step.checkpoint("tester_supplied_expected_version").not_executed(reason)
        step.outcome("Failure", reason=reason, note="No firmware baseline is available.")
        ctx.block(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    _check(step, "tester_supplied_expected_version", True, expected, "Expected a version.")
    step.outcome("Success", actual=expected)
    step.finish()

    step = ctx.step(2)
    step.start()
    response = step.redfish.get(ENDPOINT, redirects="same_origin", timeout=15,
                                headers={"Accept": "application/json"})
    status = response.status_code
    evidence = response.evidence_ids
    if status is None or (response.error and response.error.stage == "redirect"):
        reason = (f"{response.error.kind} during {response.error.stage}."
                  if response.error else "No HTTP status was received.")
        step.checkpoint("final_http_status").not_executed(reason)
        step.outcome("Failure", reason=reason, note="The final response cannot be evaluated.")
        ctx.block(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"final_uri": response.uri, "status": status})
    _check(step, "final_http_status", status == 200, status, "Expected HTTP 200.", evidence, expected=200)
    step.finish()
    if status != 200:
        ctx.not_executed_remaining(f"Expected HTTP 200, received {status}.")
        return
    if response.error is not None or not response.complete:
        reason = "Incomplete response body. Document checks require a complete response."
        ctx.block(reason)
        ctx.not_executed_remaining(reason)
        return

    step = ctx.step(3)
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

    step = ctx.step(4)
    step.start()
    actual = body.get("RedfishVersion")
    _check(step, "redfishversion_is_present", "RedfishVersion" in body, "RedfishVersion" in body,
           "RedfishVersion is missing.", evidence)
    valid = isinstance(actual, str) and bool(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", actual))
    if "RedfishVersion" in body:
        _check(step, "redfishversion_format", valid, actual, "Expected major.minor.errata.", evidence)
    else:
        step.checkpoint("redfishversion_format").not_executed("No version.")
    step.outcome("Success")
    step.finish()
    if not valid:
        ctx.not_executed_remaining("No valid version string is available.")
        return
    step = ctx.step(5)
    step.start()
    _check(step, "exact_redfishversion_match", actual == expected, actual,
           "The version differs from the firmware baseline.", evidence, expected=expected)
    step.outcome("Success")
    step.finish()
