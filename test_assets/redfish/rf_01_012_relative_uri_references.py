TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:11:16.078650+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.1",
        "DSP0266 v1.25.0 section 6.7 (relative references in response bodies and HTTP headers).",
        "RFC 3986 section 4.2 (relative-reference syntax)",
        "RFC 8288 Appendix B.3 (compatible parsing).",
        "RFC 8288 section 3 (Link parameter syntax)"
    ],
    "created_at": "2026-10-30T07:19:35.437164+00:00",
    "name": "RF-01-012 Relative URI References",
    "description": "Inspect discovered Body and GET-response header URI references for the Redfish relative-reference form requirement.",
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
            "step": "Prepare a read-only traversal of the service.",
            "checkpoints": {
                "service_origin_valid": {
                    "expected": "Verify that a valid HTTP(S) service origin is available.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 2,
            "route": "bmc_redfish",
            "step": "GET discoverable local resources and collection pages from /redfish/v1/. Do not invoke Actions or fetch external services. Inspect each response before following same-origin 301, 302, 307 or 308 redirects (maximum five).",
            "checkpoints": {
                "link_header_syntax": {
                    "expected": "Verify Link header parameter syntax under RFC 8288 section 3. Values containing non-token characters must be quoted. Record syntax failures while continuing compatible parsing and subsequent URI checks.",
                    "target_required": True
                },
                "traversal_complete": {
                    "expected": "Verify that traversal completed without:\n- Resources that could not be read.\n- Invalid links.\n- Pagination errors.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
            "step": "Classify original Body and GET-response header URI references before resolution.",
            "checkpoints": {
                "uri_reference_form": {
                    "expected": "Verify that each relative reference uses either accepted form:\n- /path: starts with a single /.\n- //authority/path: starts with // and includes a valid authority.\n\nAbsolute URIs are also allowed.",
                    "target_required": True
                },
                "relative_reference_present": {
                    "expected": "Verify that at least one applicable relative reference was found.\n\nProject coverage policy: no applicable references means FAIL for this check.",
                    "target_required": False
                },
                "discovered_scope_assessed": {
                    "expected": "Verify that all items within the discovered scope were assessed.\n\nProject coverage policy: incomplete coverage prevents PASS.",
                    "target_required": False
                }
            }
        }
    ],
    "automation": "automatic",
    "parameters": {},
    "modify_from": "2026-12-21T14:48:02.213923+08:00",
    "change_summary": [
        "Use explicit Step outcomes, checkpoint completion and replayable evidence. Rerun to verify coverage."
    ]
}

import json
import re
from collections import deque
from urllib.parse import urljoin, urlsplit, urlunsplit


class CaseFailure(AssertionError):
    """The requested resource did not meet this Case prerequisite."""


def _origin(url):
    value = urlsplit(url)
    return (value.scheme.lower(), value.hostname,
            value.port or (443 if value.scheme == "https" else 80))


def _url(reference, base):
    if not isinstance(reference, str) or not reference or any(c.isspace() for c in reference):
        raise ValueError("Empty, non-string or whitespace-containing URI")
    target = urljoin(base, reference)
    parts = urlsplit(target)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
        raise ValueError("Invalid HTTP resource URI")
    origin = _origin(target)
    # Normalize only authority spelling/default ports; preserve path case and query.
    hostname = parts.hostname
    authority = "[" + hostname + "]" if ":" in hostname else hostname
    if origin[2] != (443 if parts.scheme == "https" else 80):
        authority += ":" + str(origin[2])
    return urlunsplit((parts.scheme, authority, parts.path or "/", parts.query, ""))


def _classify(raw):
    """Classify before urljoin can hide a relative-path defect."""
    if not isinstance(raw, str):
        return "unknown", ["URI reference is not a string"]
    if not raw:
        return "relative", ["Empty relative reference"]
    if any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in raw):
        return "unknown", ["URI reference contains whitespace or control characters"]
    try:
        parts = urlsplit(raw)
        if parts.netloc:
            parts.port
    except ValueError:
        return "unknown", ["URI authority cannot be parsed"]
    if re.match(r"^[A-Za-z][A-Za-z0-9+.-]*:", raw):
        return "absolute", []
    if raw.startswith("//"):
        if not parts.netloc or not parts.hostname or raw.startswith("///"):
            return "relative", ["Network-path reference has no valid authority"]
        return "relative", []
    if raw.startswith("/"):
        return "relative", []
    return "relative", ["Relative reference must start with / or //authority"]


def _link_references(header, syntax_issues=None):
    """Parse Link targets and anchor parameters with quoted/angle-bracket boundaries."""
    if not isinstance(header, str) or not header.strip():
        raise CaseFailure("Empty or non-string Link header")
    values, start, quoted, escaped, angle = [], 0, False, False, False
    for index, char in enumerate(header):
        if quoted:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                quoted = False
        elif angle:
            if char == ">":
                angle = False
            elif char == "<":
                raise CaseFailure("Nested angle bracket in Link header")
        elif char == '"':
            quoted = True
        elif char == "<":
            angle = True
        elif char == ",":
            values.append(header[start:index].strip())
            start = index + 1
    if quoted or angle or escaped:
        raise CaseFailure("Unterminated Link header delimiter")
    values.append(header[start:].strip())
    results = []
    token = r"[!#$%&'*+.^_\x60|~0-9A-Za-z-]+"
    # Accept unquoted URI-like values with unambiguous boundaries (RFC8288 B.3).
    # Keep names token-only; reject whitespace, controls and broken delimiters.
    unquoted = r'[^\s;,"<>\\\x00-\x1f\x7f]+'
    parameter = re.compile(r"[ \t]*;[ \t]*(" + token + r')[ \t]*(?:=[ \t]*("(?:\\.|[^"\\])*"|' + unquoted + r"))?[ \t]*(?=;|$)")
    for index, value in enumerate(values):
        match = re.match(r"^<([^<>]*)>", value)
        if not match:
            raise CaseFailure("Link value has no delimited URI target")
        results.append((f"Link[{index}]/target", match.group(1)))
        offset = match.end()
        anchor_seen = False
        while value[offset:].strip():
            param = parameter.match(value, offset)
            if not param:
                raise CaseFailure(f"Uninterpretable Link parameter at Link[{index}], offset {offset}: {value[offset:offset + 120]!r}")
            name, text = param.groups()
            if text is not None and not text.startswith('"') and not re.fullmatch(token, text):
                if syntax_issues is not None:
                    syntax_issues.append({"field": f"Link[{index}]/{name}", "parameter": name,
                                          "value": text, "reason": "Parameter value contains non-token characters and requires double quotes"})
            if name.lower() == "anchor":
                if anchor_seen or text is None:
                    raise CaseFailure("Missing or duplicate Link anchor value")
                anchor_seen = True
                if text.startswith('"'):
                    text = re.sub(r"\\(.)", r"\1", text[1:-1])
                results.append((f"Link[{index}]/anchor", text))
            offset = param.end()
    return results


def _links(body):
    """Recognize explicit protocol URI fields; do not scan arbitrary prose."""
    stack = [(body, "$", False)]
    while stack:
        value, field, in_actions = stack.pop()
        if isinstance(value, dict):
            for key, child in value.items():
                location = field + "/" + key.replace("~", "~0").replace("/", "~1")
                actions = in_actions or key == "Actions"
                if key == "@odata.id":
                    yield ("action" if in_actions else "resource"), child, location
                elif key == "@odata.nextLink" or key.endswith("@odata.nextLink"):
                    yield ("action" if in_actions else "page"), child, location
                elif in_actions and key == "target":
                    yield "action", child, location
                elif key == "@Redfish.ActionInfo":
                    yield "action", child, location
                elif key == "@odata.context":
                    yield "context", child, location
                elif ("Uri" in key or "URI" in key) and isinstance(child, str):
                    yield "property", child, location
                elif isinstance(child, (dict, list)):
                    stack.append((child, location, actions))
        elif isinstance(value, list):
            stack.extend((child, field + "/" + str(index), in_actions)
                         for index, child in enumerate(value))


def _reject_json_constant(value):
    raise ValueError("Non-finite JSON constant: " + value)


def _resource_body(response):
    if response.status_code != 200:
        raise CaseFailure(f"Expected HTTP status = 200; Received HTTP status = {response.status_code}")
    try:
        body = json.loads(response.text, parse_constant=_reject_json_constant)
    except ValueError:
        raise CaseFailure("Response body is not valid JSON") from None
    if not isinstance(body, dict):
        raise CaseFailure("Response body is not a JSON object")
    return body


def _has_page_cycle(edges):
    """Topological reduction avoids recursion on large pagination graphs."""
    incoming = {}
    outgoing = {}
    for source, target in edges:
        incoming.setdefault(source, 0)
        incoming[target] = incoming.get(target, 0) + 1
        outgoing.setdefault(source, []).append(target)
    ready = deque(node for node, count in incoming.items() if count == 0)
    removed = 0
    while ready:
        node = ready.popleft()
        removed += 1
        for target in outgoing.get(node, []):
            incoming[target] -= 1
            if incoming[target] == 0:
                ready.append(target)
    return removed != len(incoming)


def _check(step, key, valid, actual, reason, evidence=(), **fields):
    cp = step.checkpoint(key)
    cp.start()
    if valid:
        cp.observe("PASS", actual=actual, evidence_ids=evidence, **fields)
    else:
        cp.observe("FAIL", actual=actual, reason=reason, evidence_ids=evidence, **fields)
    cp.finish()

def _observe(cp, valid, target, actual, evidence, reason, **fields):
    detail = dict(target_id=target, actual=actual, evidence_ids=evidence)
    if valid:
        cp.observe("PASS", **detail, **fields)
    else:
        cp.observe("FAIL", reason=reason, **detail, **fields)


def run(ctx):
    observations = {"resources": [], "uris": [], "violations": [], "excluded": [], "unread": [],
                    "header_errors": [], "header_syntax_errors": [], "header_observations": [],
                    "scope": "Explicit Body URI fields and observed GET Location/Content-Location/Link headers"}
    step = ctx.step(1)
    step.start()
    host = _url(ctx.route_origin("bmc_redfish"), "")
    origin = _origin(host)
    _check(step, "service_origin_valid", True, host, "Invalid origin.")
    step.outcome("Success", actual=host)
    step.finish()

    step = ctx.step(2)
    step.start()
    evidence_ids = []
    unavailable = []
    links = step.checkpoint("link_header_syntax")
    links.start()
    root = _url("/redfish/v1/", host)
    queue, scheduled = deque([root]), {root}
    resources, aliases, page_edges = set(), {}, set()
    errors = observations["unread"]

    def unread(uri, reason, source=None):
        errors.append({"uri": uri, "source": source, "reason": reason})
    def inspect_uri(raw, source, field, kind):
        classification, issues = _classify(raw)
        item = {"source": source, "field": field, "uri": raw, "kind": kind, "classification": classification, "issues": issues}
        item["evidence_id"] = evidence_ids[-1]
        observations["uris"].append(item)
        if issues:
            observations["violations"].append(item)
        return issues


    redirect_statuses = (301, 302, 307, 308)

    def inspect_hop(hop):
        uri, present = hop.uri, {}
        for name, value in hop.headers:
            present.setdefault(name.lower(), []).append(value)
        evidence_ids.append(hop.evidence_ids[-1])
        if hop.error is not None or not hop.complete:
            reason = f"Incomplete HTTP response for {uri}"
            unavailable.append(reason)
            raise CaseFailure(reason)
        names = ("location", "content-location", "link")
        observations["header_observations"].append({
            "response_uri": uri, "present": [n for n in names if n in present],
            "absent": [n for n in names if n not in present]})
        location_issues = []
        for name in ("location", "content-location"):
            for value in present.get(name, []):
                issues = inspect_uri(value, uri, "headers/" + name, "header")
                if name == "location":
                    location_issues.extend(issues)
        if "link" in present:
            details = []
            for header_index, value in enumerate(present["link"], 1):
                syntax_issues = []
                try:
                    for field, reference in _link_references(value, syntax_issues):
                        inspect_uri(reference, uri, "headers/" + field, "header")
                except CaseFailure as error:
                    item = {"source": uri, "evidence_id": hop.evidence_ids[-1], "header_index": header_index, "reason": str(error)}
                    observations["header_errors"].append(item)
                    unread(uri, "Link header cannot be completely interpreted", item)
                    syntax_issues.append({"reason": str(error)})
                details.extend(dict(issue, header_index=header_index) for issue in syntax_issues)
            observations["header_syntax_errors"].extend(details)
            _observe(links, not details, uri, {"uri": uri, "evidence_id": hop.evidence_ids[-1], "issues": details},
                     [hop.evidence_ids[-1]], "Link header contains invalid parameter syntax.")
        if hop.status_code in redirect_statuses and location_issues:
            raise CaseFailure("Advertised redirect URI violates relative-reference rules")

    def allow_target(uri):
        path = urlsplit(uri).path
        return "/Actions/" not in path and not path.endswith("/Actions")

    with step.redfish.traversal(redirect_statuses=redirect_statuses, max_redirects=5,
                         allow_target=allow_target, inspect_hop=inspect_hop) as get:
        while queue:
            requested = queue.popleft()
            try:
                response = get(requested)
                final, body = response.uri, _resource_body(response)
            except (CaseFailure, ValueError) as error:
                reason = str(error)
                unread(requested, reason)
                continue
            aliases[requested] = final
            if final in resources:
                continue
            resources.add(final)
            observations["resources"].append({"request_uri": requested, "final_uri": final})
            if "@odata.id" not in body:
                unread(final, "Missing top-level @odata.id; resource URI evidence is incomplete")
            if requested == root and not (
                    isinstance(body.get("@odata.type"), str) and re.fullmatch(
                        r"#ServiceRoot(?:\.v[0-9]+_[0-9]+_[0-9]+)?\.ServiceRoot", body["@odata.type"])):
                unread(final, "Starting endpoint does not identify ServiceRoot")
            for kind, reference, field in _links(body):
                issues = inspect_uri(reference, final, field, kind)
                source = {"resource": final, "field": field}
                if kind in ("action", "context", "property"):
                    observations["excluded"].append({"source": source, "uri": reference,
                                                     "reason": "Inspected only; no Action, metadata or non-resource request"})
                    continue
                if issues:
                    unread(final, "Invalid advertised URI was not requested", source)
                    continue
                try:
                    target = _url(reference, final)
                except (ValueError, TypeError):
                    unread(final, "Resource URI could not be resolved", source)
                    continue
                if _origin(target) != origin:
                    observations["excluded"].append({"source": source, "uri": reference,
                                                     "reason": "External service; reference inspected, not traversed"})
                    continue
                if "/Actions/" in urlsplit(target).path or urlsplit(target).path.endswith("/Actions"):
                    observations["excluded"].append({"source": source, "uri": reference,
                                                     "reason": "Action endpoint is not invoked"})
                    continue
                if kind == "page":
                    page_edges.add((final, target))
                if target not in scheduled:
                    scheduled.add(target)
                    queue.append(target)
    if _has_page_cycle({(aliases.get(a, a), aliases.get(b, b)) for a, b in page_edges}):
        unread(root, "Collection pagination cycle detected")
    if any("link" in h["present"] for h in observations["header_observations"]):
        if errors:
            links.incomplete(errors[0]["reason"])
        else:
            links.finish()
    elif errors:
        links.not_executed("No Link header observed. Traversal was incomplete. " + errors[0]["reason"])
    else:
        links.skip("No response in the completed traversal contained a Link header.")
    coverage = step.checkpoint("traversal_complete")
    if unavailable:
        coverage.not_executed(unavailable[0])
        ctx.block(unavailable[0])
        step.outcome("Failure", reason=unavailable[0], note="The traversal scope is incomplete.")
    else:
        _check(step, "traversal_complete", not errors,
               {"unread": errors, "excluded": observations["excluded"]},
               errors[0]["reason"] if errors else "Incomplete traversal.", evidence_ids)
        step.outcome("Success", actual={"issues": len(errors)})
    step.finish()
    if not observations['uris']:
        reason = "No service-provided evidence was obtained."
        ctx.block(reason)
        ctx.not_executed_remaining(reason)
        return observations

    step = ctx.step(3)
    step.start()
    references = step.checkpoint("uri_reference_form")
    references.start()
    for item in observations["uris"]:
        target = item["source"] + "#" + item["field"]
        _observe(references, not item["issues"], target, item,
                 [item['evidence_id']], ", ".join(item["issues"]))
    references.finish()
    observations["uri_occurrence_count"] = len(observations["uris"])
    counts = {area: {category: 0 for category in ("relative", "absolute", "unknown")}
              for area in ("body", "headers")}
    for item in observations["uris"]:
        counts["headers" if item["kind"] == "header" else "body"][item["classification"]] += 1
    observations["counts"] = counts
    relative_count = sum(values["relative"] for values in counts.values())
    observations["relative_reference_count"] = relative_count
    seen_headers = {name for item in observations["header_observations"] for name in item["present"]}
    observations["absent_headers"] = sorted({"location", "content-location", "link"} - seen_headers)
    if not relative_count and unavailable:
        step.checkpoint("relative_reference_present").not_executed(unavailable[0])
    else:
        _check(step, "relative_reference_present", bool(relative_count),
               {"counts": counts, "absent_headers": observations["absent_headers"]},
               "No applicable relative URI references were found.", evidence_ids)
    observations["resource_response_count"] = len(resources)
    observations["traversal_complete"] = not errors
    if unavailable:
        step.checkpoint("discovered_scope_assessed").not_executed(unavailable[0])
        ctx.block(unavailable[0])
    else:
        _check(step, "discovered_scope_assessed", not errors, {"unread": errors},
               "The discovered scope was not fully assessed.", evidence_ids)
    step.outcome("Success")
    step.finish()
    return observations
