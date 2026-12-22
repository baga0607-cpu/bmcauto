TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:15.950191+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.7 Table 4",
        "DSP0266 v1.25.0 section 7.2.4 (OData metadata)",
        "DSP0266 v1.25.0 section 8.4.2 (OData metadata)",
        "DSP0266 v1.25.0 section 11.1.4 (CSDL format)."
    ],
    "created_at": "2026-10-19T03:27:51.085627+00:00",
    "name": "RF-01-004 Metadata Document Endpoint",
    "description": "GET /redfish/v1/$metadata and verify the minimum XML Edmx document identity.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Send GET /redfish/v1/$metadata and follow supported same-origin redirects.",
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
            "step": "Parse the response bytes as XML using the declared encoding.",
            "checkpoints": {
                "xml_parser_safety_boundary": {
                    "expected": "Verify that the XML document contains no DTD declaration.\n\nThis is a parser safeguard: DTD processing is disabled.",
                    "target_required": False
                },
                "valid_xml": {
                    "expected": "Verify that the response body can be parsed as XML.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
            "step": "Read the root element name, namespace and Version attribute.",
            "checkpoints": {
                "root_local_name": {
                    "expected": "Verify that the root local name is Edmx.",
                    "target_required": False
                },
                "root_namespace": {
                    "expected": "Verify that the root namespace is http://docs.oasis-open.org/odata/ns/edmx.",
                    "target_required": False
                },
                "edmx_version_attribute": {
                    "expected": "Verify that the root element has a Version attribute with:\n- No namespace prefix.\n- The exact value \"4.0\".",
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

import xml.etree.ElementTree as ET

ENDPOINT = "/redfish/v1/$metadata"

class UnsupportedDTD(ValueError):
    """Parser boundary; do not resolve or expand DTD entities."""

class MetadataTreeBuilder(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise UnsupportedDTD("DTD processing is disabled")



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
                                headers={"Accept": "application/xml"})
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
        body = ET.fromstring(response.content, parser=ET.XMLParser(target=MetadataTreeBuilder()))
    except (ET.ParseError, LookupError, ValueError) as error:
        reason = str(error) or "Invalid XML document."
        unsafe = isinstance(error, UnsupportedDTD)
        failed = "xml_parser_safety_boundary" if unsafe else "valid_xml"
        other = "valid_xml" if unsafe else "xml_parser_safety_boundary"
        _check(step, failed, False, reason, reason, evidence)
        step.checkpoint(other).not_executed(reason)
        step.outcome("Failure", reason=reason, note="Cannot inspect the Edmx root.")
        step.finish()
        ctx.not_executed_remaining(reason)
        return
    _check(step, "xml_parser_safety_boundary", True, "No DTD processed", "Unexpected DTD.", evidence)
    _check(step, "valid_xml", True, "Parsed", "Invalid XML.", evidence)
    step.outcome("Success", actual=body.tag)
    step.finish()

    step = ctx.step(3)
    step.start()
    namespace, _, local = body.tag.rpartition("}")
    for key, actual, expected in (
        ("root_local_name", local, "Edmx"),
        ("root_namespace", namespace.lstrip("{"), "http://docs.oasis-open.org/odata/ns/edmx"),
        ("edmx_version_attribute", body.get("Version"), "4.0"),
    ):
        _check(step, key, actual == expected, actual, f"Expected {expected}.", evidence, expected=expected)
    step.outcome("Success")
    step.finish()
