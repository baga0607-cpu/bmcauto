TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:15.934562+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.7 Table 4",
        "DSP0266 v1.25.0 section 7.2.4",
        "DSP0266 v1.25.0 section 8.4.3 Table 15 (OData service document)."
    ],
    "created_at": "2026-10-19T01:53:55.572569+00:00",
    "name": "RF-01-003 OData Service Document Endpoint",
    "description": "GET /redfish/v1/odata and verify the metadata context and the minimum service document entry structure.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Send GET /redfish/v1/odata and follow supported same-origin redirects.",
            "route": "bmc_redfish",
            "checkpoints": {
                "final_http_status": {
                    "expected": "Verify that the final HTTP status is 200.",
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
            "step": "Read and resolve @odata.context against the response URI.",
            "checkpoints": {
                "metadata_context_uri_string": {
                    "expected": "Verify that @odata.context meets all conditions:\n- It is a string.\n- It is not empty.\n- It contains no whitespace or control characters.",
                    "target_required": False
                },
                "metadata_context_target": {
                    "expected": "Verify that @odata.context resolves to this service at /redfish/v1/$metadata.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 4,
            "step": "Read value and inspect each service document entry.",
            "checkpoints": {
                "value_is_an_array": {
                    "expected": "Verify that value is an array. An empty array is allowed.",
                    "target_required": False
                },
                "value_d_is_an_object": {
                    "expected": "Verify that each entry is an object.",
                    "target_required": True
                },
                "value_d_name_is_a_string": {
                    "expected": "Verify that each entry contains a string name.",
                    "target_required": True
                },
                "value_d_url_is_a_string": {
                    "expected": "Verify that each entry contains a string url.",
                    "target_required": True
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

ENDPOINT = "/redfish/v1/odata"

def _origin(url):
    value = urlsplit(url)
    return (value.scheme.lower(), value.hostname,
            value.port or (443 if value.scheme == "https" else 80))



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
    uri = body.get("@odata.context")
    valid = isinstance(uri, str) and bool(uri) and not any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in uri)
    _check(step, "metadata_context_uri_string", valid, uri, "Invalid @odata.context URI.", evidence)
    if valid:
        try:
            resolved = urljoin(response.uri, uri)
            parts = urlsplit(resolved)
            local = (not parts.username and not parts.password and _origin(resolved) == _origin(response.uri)
                     and parts.path == "/redfish/v1/$metadata")
        except ValueError:
            local = False
        _check(step, "metadata_context_target", local, uri, "Expected local /redfish/v1/$metadata.", evidence)
    else:
        step.checkpoint("metadata_context_target").not_executed("No usable context URI.")
    step.outcome("Success")
    step.finish()

    step = ctx.step(4)
    step.start()
    entries = body.get("value")
    _check(step, "value_is_an_array", isinstance(entries, list), type(entries).__name__, "Expected an array.", evidence)
    for key, field in (("value_d_is_an_object", None), ("value_d_name_is_a_string", "name"),
                       ("value_d_url_is_a_string", "url")):
        cp = step.checkpoint(key)
        if not isinstance(entries, list):
            cp.not_executed("No value array.")
            continue
        if not entries:
            cp.skip("Empty service document array.")
            continue
        cp.start()
        for index, entry in enumerate(entries):
            if field and not isinstance(entry, dict):
                continue
            value = entry[field] if field and field in entry else None if field else entry
            valid = isinstance(value, str if field else dict)
            detail = dict(target_id=f"value[{index}]", actual=type(value).__name__, evidence_ids=evidence)
            if valid:
                cp.observe("PASS", **detail)
            else:
                cp.observe("FAIL", reason=f"Invalid {field or 'entry'} type.", **detail)
        if field and not any(isinstance(e, dict) for e in entries):
            cp.not_executed("No object entries.")
        else:
            cp.finish()
    step.outcome("Success")
    step.finish()
