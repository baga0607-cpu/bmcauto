TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:15:41.627003+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.7, Table 4 (/redfish/v1/openapi.yaml)",
        "DSP0266 v1.25.0 section 11.3.4, Table 33 (openapi.yaml terms)."
    ],
    "created_at": "2026-10-30T13:56:21.765986+08:00",
    "name": "RF-01-008 OpenAPI Document Endpoint",
    "description": "Verify the minimum OpenAPI document structure when the endpoint is available; conditionally accept explicitly confirmed absence of this optional endpoint.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Send GET /redfish/v1/openapi.yaml and follow supported same-origin redirects.",
            "route": "bmc_redfish",
            "checkpoints": {
                "endpoint_status": {
                    "expected": "Verify the response using these acceptance rules:\n\n- PASS: HTTP 200.\n- C-PASS - HTTP 404: The message exactly matches \"The URI /redfish/v1/openapi.yaml was not found.\"\n- C-PASS - HTTP 400: A single @Message.ExtendedInfo entry contains both:\n  - MessageId: Base.1.16.InvalidURI\n  - Message: \"The URI /redfish/v1/openapi.yaml was not found.\" (exact match)\n- FAIL: Any other response.\n\nC-PASS is a project acceptance policy. Include the actual response and acceptance reason in Note, and skip the remaining document checks.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 2,
            "step": "Parse the response body as a single YAML document.",
            "checkpoints": {
                "yaml_parseable": {
                    "expected": "Verify that the response body can be parsed as YAML.",
                    "target_required": False
                },
                "top_level_object": {
                    "expected": "Verify that the top-level YAML value is an object.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
            "step": "Read the openapi, info and paths properties.",
            "checkpoints": {
                "openapi_is_present_and_is_a_string": {
                    "expected": "Verify that openapi is present and is a string.",
                    "target_required": False
                },
                "info_is_present_and_is_an_object": {
                    "expected": "Verify that info is present and is an object.",
                    "target_required": False
                },
                "paths_is_present_and_is_an_object": {
                    "expected": "Verify that paths is present and is an object.",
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
import yaml

ENDPOINT = "/redfish/v1/openapi.yaml"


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
                                headers={"Accept": "application/yaml"})
    status = response.status_code
    evidence = response.evidence_ids
    if status is None or (response.error and response.error.stage == "redirect"):
        reason = (f"{response.error.kind} during {response.error.stage}."
                  if response.error else "No HTTP status was received.")
        step.checkpoint("endpoint_status").not_executed(reason)
        step.outcome("Failure", reason=reason, note="The final response cannot be evaluated.")
        ctx.block(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"final_uri": response.uri, "status": status})
    if status in (400, 404):
        if not response.complete:
            reason = "Cannot verify the optional endpoint absence from a partial body."
            step.checkpoint("endpoint_status").not_executed(reason)
            ctx.block(reason)
            step.finish()
            ctx.not_executed_remaining(reason)
            return
        try:
            payload = response.json()
        except ValueError:
            payload = None
        error = payload.get("error", payload) if isinstance(payload, dict) else {}
        error = error if isinstance(error, dict) else {}
        message = "The URI /redfish/v1/openapi.yaml was not found."
        details = error.get("@Message.ExtendedInfo")
        absent = error.get("message") == message if status == 404 else (
            isinstance(details, list) and any(isinstance(item, dict)
                and item.get("MessageId") == "Base.1.16.InvalidURI"
                and item.get("Message") == message for item in details))
        if absent:
            cp = step.checkpoint("endpoint_status")
            cp.start()
            cp.observe("C-PASS", actual={"status": status, "message": message}, evidence_ids=evidence,
                       note=f"DUT returned HTTP {status} with the required missing-URI evidence. DSP0266 Table 4 recommends this optional endpoint.")
            cp.finish()
            step.finish()
            ctx.skip_remaining("Optional endpoint absent. No OpenAPI document is available.")
            return
    _check(step, "endpoint_status", status == 200, status, "Expected HTTP 200.", evidence, expected=200)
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
        body = yaml.safe_load(response.text)
    except yaml.YAMLError:
        reason = "Response body cannot be parsed as YAML."
        step.outcome("Failure", reason=reason, note="Cannot inspect the document object or its properties.")
        _check(step, "yaml_parseable", False, "Parse failed", reason, evidence)
        step.checkpoint("top_level_object").not_executed(reason)
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    step.outcome("Success", actual={"top_level_type": type(body).__name__})
    _check(step, "yaml_parseable", True, "Parsed", "Invalid YAML.", evidence)
    _check(step, "top_level_object", isinstance(body, dict), type(body).__name__,
           "Expected a YAML object.", evidence, expected="YAML object")
    step.finish()
    if not isinstance(body, dict):
        ctx.not_executed_remaining("Expected a YAML object.")
        return

    step = ctx.step(3)
    step.start()
    for key, name, kind in (("openapi_is_present_and_is_a_string", "openapi", str),
                            ("info_is_present_and_is_an_object", "info", dict),
                            ("paths_is_present_and_is_an_object", "paths", dict)):
        value = body.get(name)
        _check(step, key, isinstance(value, kind), type(value).__name__ if name in body else "missing",
               f"{name} must be a {kind.__name__}.", evidence)
    step.outcome("Success")
    step.finish()
