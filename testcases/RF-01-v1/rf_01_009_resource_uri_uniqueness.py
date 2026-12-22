TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:32:50.628644+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.1 (unique resource paths)",
        "DSP0266 v1.25.0 section 9.6.2 (resource identity)",
        "DSP0266 v1.25.0 section 7.2.2 (collection pagination)."
    ],
    "created_at": "2026-10-30T14:05:45.102559+08:00",
    "name": "RF-01-009 Resource URI Uniqueness",
    "description": "Traverse discoverable local Redfish resources and collection pages; assess resource identity path uniqueness within the observed scope.",
    "test_method": [
        {
            "step_number": 1,
            "step": "Prepare a read-only traversal of the service.",
            "checkpoints": {
                "task_origin_available": {
                    "expected": "Verify that a valid HTTP(S) service origin is available.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 2,
            "step": "GET discoverable local resources and collection pages from /redfish/v1/. Do not invoke Actions or fetch external services.",
            "route": "bmc_redfish",
            "checkpoints": {
                "resource_identity_evidence": {
                    "expected": "Verify that each resource supplies usable identity and type metadata.",
                    "target_required": True
                },
                "collection_pagination_identity": {
                    "expected": "Verify matching collection identity and type across pagination links.",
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
            "step": "Group identity paths and compare resource URLs and proven collection-page relationships. Record the number of resource/page responses observed. Record the number of distinct identity paths observed.",
            "checkpoints": {
                "identity_path_uniqueness_within_observed_scope": {
                    "expected": "Verify that each observed identity path maps to one established resource identity.\n\nProject coverage policy:\n- An unresolved identity group fails this check.\n- An unresolved group does not, by itself, prove an identity collision.",
                    "target_required": True
                },
                "scope_sufficient_for_pass": {
                    "expected": "Verify that all items within the discovered scope were assessed.\n\nProject coverage policy: incomplete coverage prevents PASS.",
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


def _links(body):
    """Yield typed links and exclusions without guessing arbitrary string properties."""
    stack = [(body, "$")]
    while stack:
        value, field = stack.pop()
        if isinstance(value, dict):
            for key, child in value.items():
                location = field + "/" + key.replace("~", "~0").replace("/", "~1")
                if key == "Actions":
                    yield "action", child, location
                elif key == "@odata.id":
                    yield "resource", child, location
                elif key == "@odata.nextLink" or key.endswith("@odata.nextLink"):
                    yield "page", child, location
                elif isinstance(child, (dict, list)):
                    stack.append((child, location))
        elif isinstance(value, list):
            stack.extend((child, field + "/" + str(index)) for index, child in enumerate(value))


def _reject_json_constant(value):
    raise ValueError("Non-finite JSON constant: " + value)


def _fetch(session, url, origin, cache):
    chain = []
    current = url
    try:
        for hop in range(6):
            if current in chain:
                raise CaseFailure('Redirect loop detected')
            if current in cache:
                result = cache[current]
                if isinstance(result, Exception):
                    raise result
                for alias in chain:
                    cache[alias] = result
                return result
            chain.append(current)
            response = session(current, headers={'Accept': 'application/json'})


            if response.status_code in (301, 302, 307, 308):
                location = next(iter(response.values('Location')), None)
                if not location:
                    raise CaseFailure('Redirect response has no Location')
                try:
                    target = _url(location, current)
                except ValueError:
                    raise CaseFailure('Redirect URL is invalid') from None
                if _origin(target) != origin:
                    raise CaseFailure('Redirect leaves Task origin; credentials were not forwarded')
                if '/Actions/' in urlsplit(target).path or urlsplit(target).path.endswith('/Actions'):
                    raise CaseFailure('Redirect to an Action endpoint was not followed')
                if hop == 5:
                    raise CaseFailure('Redirect limit exceeded (5 redirects)')
                current = target
                continue
            if response.status_code != 200:
                raise CaseFailure(f'Expected HTTP status = 200; Received HTTP status = {response.status_code}')
            try:
                body = json.loads(response.text, parse_constant=_reject_json_constant)
            except ValueError:
                raise CaseFailure('Response body is not valid JSON') from None
            if not isinstance(body, dict):
                raise CaseFailure('Response body is not a JSON object')
            result = (current, body)
            for alias in chain:
                cache[alias] = result
            return result
        raise CaseFailure('Redirect could not complete')
    except CaseFailure as error:
        for attempted in chain:
            cache[attempted] = error
        raise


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
    observations = {'resources': [], 'links': [], 'excluded': [], 'unread': [], 'unresolved': [], 'scope': 'Local structured resource links and collection pages'}
    step = ctx.step(1)
    step.start()
    host = _url(ctx.route_origin("bmc_redfish"), "")
    origin = _origin(host)
    _check(step, "task_origin_available", True, host, "Invalid origin.")
    step.outcome("Success", actual=host)
    step.finish()

    step = ctx.step(2)
    step.start()
    evidence_ids = []
    unavailable = []

    def session(uri, **options):
        response = step.redfish.get(uri, **options)
        evidence_ids.extend(response.evidence_ids)
        if response.error is not None or not response.complete:
            reason = f"Incomplete HTTP response for {uri}"
            unavailable.append(reason)
            raise CaseFailure(reason)
        return response

    root = _url('/redfish/v1/', host)
    queue = deque([root])
    scheduled = {root}
    cache = {}
    resources = {}
    aliases = {}
    page_edges = set()
    errors = observations['unread']

    def unread(uri, reason, source=None):
        errors.append({'uri': uri, 'source': source, 'reason': reason})

    identities = step.checkpoint("resource_identity_evidence")
    identities.start()
    pagination = step.checkpoint("collection_pagination_identity")
    pagination.start()
    compared = 0
    while queue:
        requested = queue.popleft()
        try:
            final, body = _fetch(session, requested, origin, cache)
        except CaseFailure as error:
            reason = str(error)
            cache[requested] = CaseFailure(reason)
            unread(requested, reason)
            continue
        aliases[requested] = final
        if final in resources:
            continue
        identity = body.get('@odata.id')
        resource_type = body.get('@odata.type')
        identity_path = None
        try:
            declared = _url(identity, final)
            if urlsplit(identity).fragment:
                raise ValueError('Top-level fragment identity cannot establish a resource path')
            identity_path = urlsplit(declared).path
        except (ValueError, TypeError):
            unread(final, 'Missing or unusable top-level @odata.id')
        if not isinstance(resource_type, str) or not resource_type:
            unread(final, 'Missing or unusable @odata.type; identity evidence is incomplete')
        if requested == root and (not (isinstance(resource_type, str) and re.fullmatch('#ServiceRoot(?:\\.v[0-9]+_[0-9]+_[0-9]+)?\\.ServiceRoot', resource_type))):
            unread(final, 'Starting endpoint does not identify ServiceRoot')
        record = {'request_uri': requested, 'final_uri': final, '@odata.id': identity, '@odata.type': resource_type, 'identity_path': identity_path}
        resources[final] = record
        observations['resources'].append(record)
        _observe(identities, identity_path is not None and isinstance(resource_type, str) and bool(resource_type),
                 final, record, evidence_ids[-1:], "Missing resource identity or type.")
        for kind, reference, field in _links(body):
            source = {'resource': final, 'field': field}
            if kind == 'action':
                observations['excluded'].append({'source': source, 'reason': 'Actions subtree is excluded'})
                continue
            try:
                target = _url(reference, final)
            except (ValueError, TypeError):
                unread(final, 'Invalid ' + kind + ' link at ' + field, source)
                continue
            link = {'source': source, 'reference': reference, 'target': target, 'kind': kind}
            observations['links'].append(link)
            if _origin(target) != origin:
                observations['excluded'].append(dict(link, reason='External service is excluded'))
                continue
            if '/Actions/' in urlsplit(target).path or urlsplit(target).path.endswith('/Actions'):
                observations['excluded'].append(dict(link, reason='Action endpoint is excluded'))
                continue
            if kind == 'page':
                page_edges.add((final, target))
            if target not in scheduled:
                scheduled.add(target)
                queue.append(target)
    resolved_edges = {(aliases.get(a, a), aliases.get(b, b)) for a, b in page_edges}
    if _has_page_cycle(resolved_edges):
        unread(root, 'Collection pagination cycle detected')
    page_pairs = set()
    for parent, page in sorted(resolved_edges):
        left, right = (resources.get(parent), resources.get(page))
        if left is None or right is None:
            continue
        kind = left['@odata.type']
        valid = isinstance(kind, str) and kind.endswith('Collection') and (kind == right['@odata.type']) and (left['identity_path'] is not None) and (left['identity_path'] == right['identity_path'])
        compared += 1
        _observe(pagination, valid, page, {"parent": parent, "page": page}, evidence_ids,
                 "Collection identity or type differs between pages.")
        if valid:
            page_pairs.add((parent, page))
        else:
            unread(page, 'Pagination identity cannot be established', parent)
    if resources and unavailable:
        identities.incomplete(unavailable[0])
    elif resources:
        identities.finish()
    else:
        identities.not_executed("No readable resources.")
    if compared and compared < len(resolved_edges):
        pagination.incomplete("Not all collection pages could be compared.")
    elif compared:
        pagination.finish()
    elif page_edges:
        pagination.not_executed("Cannot compare unread pages.")
    else:
        pagination.skip("No pagination links were found.")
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
    if not resources:
        reason = "No service-provided evidence was obtained."
        ctx.block(reason)
        ctx.not_executed_remaining(reason)
        return observations

    step = ctx.step(3)
    step.start()
    unique = step.checkpoint("identity_path_uniqueness_within_observed_scope")
    unique.start()
    representatives = {uri: uri for uri in resources}

    def find(uri):
        while representatives[uri] != uri:
            representatives[uri] = representatives[representatives[uri]]
            uri = representatives[uri]
        return uri
    for parent, page in sorted(page_pairs):
        representatives[find(page)] = find(parent)
    groups = {}
    for uri, record in resources.items():
        path = record['identity_path']
        if path is not None:
            groups.setdefault(path, []).append(uri)
    for path, uris in sorted(groups.items()):
        instances = {find(uri) for uri in uris}
        resolved = len(instances) == 1
        details = {'identity_path': path, 'responses': [resources[uri] for uri in uris], 'classification': 'No distinct-instance evidence' if resolved else 'Unresolved alias or identity collision'}
        _observe(unique, resolved, path, details, evidence_ids, "Unresolved alias or identity collision.")
        if not resolved:
            observations['unresolved'].append(details)
    if groups:
        unique.finish()
    else:
        unique.not_executed("No usable identity path.")
    observations["identity_path_count"] = len(groups)
    observations["resource_response_count"] = len(resources)
    observations["traversal_complete"] = not errors
    if unavailable:
        step.checkpoint("scope_sufficient_for_pass").not_executed(unavailable[0])
        ctx.block(unavailable[0])
    else:
        _check(step, "scope_sufficient_for_pass", not errors, {"unread": errors},
               "The discovered scope was not fully assessed.", evidence_ids)
    step.outcome("Success")
    step.finish()
    return observations
