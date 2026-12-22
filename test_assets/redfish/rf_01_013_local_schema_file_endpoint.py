TEST_CASE = {
    "schema_version": 1,
    "modified_at": "2026-12-22T10:12:28.195979+08:00",
    "test_type": "compliance",
    "spec_ref": [
        "DSP0266 v1.25.0 section 6.7 Table 4 (/redfish/v1/Schemas/<SchemaFile>, Required=No)",
        "DSP0266 v1.25.0 section 8.4.2.1 (local schema references).",
        "DSP0268 v2026.2 section 6.61.3 (JsonSchemaFile Location/Uri and ArchiveUri/ArchiveFile).",
        "DSP0266 v1.25.0 section 11.1.4 (CSDL and JSON Schema format).",
        "DSP0266 v1.25.0 section 11.2.4 (CSDL and JSON Schema format)."
    ],
    "created_at": "2026-10-30T07:27:24.936887+00:00",
    "name": "RF-01-013 Local Schema File Endpoint",
    "description": "Retrieve advertised local schema files and assess document recognition separately from the recommended /redfish/v1/Schemas/ endpoint.",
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
            "step": "GET ServiceRoot, the advertised JsonSchemas collection, its pages and descriptors.",
            "route": "bmc_redfish",
            "checkpoints": {
                "declared_local_files_found": {
                    "expected": "Verify that at least one supported local schema file is declared.",
                    "target_required": False
                },
                "discovery_complete": {
                    "expected": "Verify that all advertised declarations and pages are readable and valid.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 3,
            "step": "GET each declared local schema file or archive.",
            "route": "bmc_redfish",
            "checkpoints": {
                "declared_file_acquisition": {
                    "expected": "Verify successful acquisition of each declared local file (HTTP 200).",
                    "target_required": True
                }
            }
        },
        {
            "step_number": 4,
            "step": "Read the declared archive member if applicable and parse the schema document.",
            "checkpoints": {
                "schema_document_recognition": {
                    "expected": "Verify the minimum document structure for the declared file type:\n- JSON Schema.\n- CSDL XML.\n\nThis check performs minimum document recognition, not full schema validation.",
                    "target_required": True
                },
                "recommended_json_schema_dialect": {
                    "expected": "For a recognized JSON schema document, assess its declared dialect:\n- PASS: Uses http://redfish.dmtf.org/schemas/v1/redfish-schema-v1.json.\n- C-PASS: Uses another dialect accepted by the supported document-recognition checks.\n\nC-PASS is a project acceptance policy. Include the actual file, dialect and acceptance reason in Note.",
                    "target_required": True
                },
                "all_declared_files_verified": {
                    "expected": "Verify that every supported declared file was acquired and recognized.",
                    "target_required": False
                }
            }
        },
        {
            "step_number": 5,
            "step": "Assess the recommended /redfish/v1/Schemas/ endpoint and the verified scope.",
            "checkpoints": {
                "recommended_schemas_endpoint_assessment": {
                    "expected": "Assess the advertised /redfish/v1/Schemas/<SchemaFile> entries:\n- PASS: At least one advertised entry was successfully retrieved and recognized.\n- C-PASS: No advertised entry was verified.\n\nC-PASS is a project acceptance policy:\n- Explain the observed scope and acceptance reason in Note.\n- Missing verified evidence does not prove that the endpoint is absent.\n- Evaluate files at other declared local locations independently.",
                    "target_required": False
                },
                "complete_local_file_verification": {
                    "expected": "Verify that all required checks completed:\n- Discovery is complete.\n- Every declared supported local file was successfully retrieved.\n- Every retrieved file passed the supported document-recognition checks.\n\nProject acceptance policy:\n- Required failures keep the Case at FAIL, even if a recommendation check is C-PASS.\n- If an unsupported archive is the only remaining obstacle, retain the Case outcome Block.",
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

import io
import zipfile
import zlib
from types import SimpleNamespace
import json
import re
from collections import deque
from urllib.parse import urljoin, urlsplit, urlunsplit
import xml.etree.ElementTree as ET


class CaseFailure(AssertionError):
    """The requested resource did not meet this Case prerequisite."""



class ArchiveUnsupported(Exception):
    """The archive cannot be verified using this test's supported formats."""

class UnsupportedDTD(ValueError):
    pass

class SchemaTreeBuilder(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise UnsupportedDTD("DTD processing is disabled")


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


def _pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON property")
        result[key] = value
    return result


def _bad_constant(value):
    raise ValueError("Non-finite JSON constant")


def _json(text):
    try:
        value = json.loads(text, object_pairs_hook=_pairs, parse_constant=_bad_constant)
    except ValueError:
        raise CaseFailure("Response is not an unambiguous JSON document") from None
    if not isinstance(value, dict):
        raise CaseFailure("Response is not a JSON object")
    return value


def _local(raw, base, origin):
    target = _url(raw, base)
    if urlsplit(raw).fragment:
        raise ValueError("File or discovery URI contains a fragment")
    if _origin(target) != origin:
        raise ValueError("URI leaves the Task origin")
    path = urlsplit(target).path
    if "/Actions/" in path or path.endswith("/Actions"):
        raise ValueError("Action endpoint is excluded")
    return target


def _fetch(session, uri, accept, origin, cache):
    chain, current = ([], uri)
    try:
        for hop in range(6):
            if current in chain:
                raise CaseFailure('Redirect loop detected')
            key = (current, accept)
            if key in cache:
                result = cache[key]
                if isinstance(result, Exception):
                    raise result
                for alias in chain:
                    cache[alias, accept] = result
                return result
            chain.append(current)
            response = session(current, headers={'Accept': accept})



            if response.status_code in (301, 302, 307, 308):
                location = next(iter(response.values('Location')), None)
                if not location:
                    raise CaseFailure('Redirect response has no Location')
                try:
                    target = _local(location, current, origin)
                except (ValueError, TypeError):
                    raise CaseFailure('Redirect URL is invalid or outside the permitted local scope') from None
                if hop == 5:
                    raise CaseFailure('Redirect limit exceeded (5 redirects)')
                current = target
                continue
            if response.status_code != 200:
                raise CaseFailure(f'Expected HTTP status = 200; Received HTTP status = {response.status_code}')
            result = (current, response)
            for alias in chain:
                cache[alias, accept] = result
            return result
        raise CaseFailure('Redirect could not complete')
    except CaseFailure as error:
        for alias in chain:
            cache[alias, accept] = error
        raise

ARCHIVE_ACCEPT = "*/*"

MAX_MEMBER_BYTES = 32 * 1024 * 1024


def _archive_member(response, uri, member, kind):
    data = io.BytesIO(response.content)
    if not zipfile.is_zipfile(data):
        if urlsplit(uri).path.lower().endswith(".zip") or response.content.startswith(b"PK"):
            raise CaseFailure("Declared ZIP is invalid")
        raise ArchiveUnsupported("Unsupported archive format; member was not verified")
    try:
        with zipfile.ZipFile(data) as archive:
            matches = [item for item in archive.infolist() if item.filename == member]
            if len(matches) != 1 or matches[0].is_dir():
                raise CaseFailure("Declared ArchiveFile is missing or ambiguous: " + member)
            item = matches[0]
            if item.flag_bits & 1 or item.file_size > MAX_MEMBER_BYTES:
                raise ArchiveUnsupported("Encrypted or oversized member exceeds test capability")
            with archive.open(item) as stream:
                content = stream.read(MAX_MEMBER_BYTES + 1)
            if len(content) > MAX_MEMBER_BYTES:
                raise ArchiveUnsupported("Member exceeds test size limit")
            return SimpleNamespace(content=content, text=content.decode("utf-8-sig") if kind == "json" else "")
    except NotImplementedError as error:
        raise ArchiveUnsupported("Unsupported ZIP compression") from error
    except (zipfile.BadZipFile, UnicodeError, EOFError, zlib.error) as error:
        raise CaseFailure("Invalid ZIP member or document encoding") from error


def _recognize(response, kind):
    if kind=="json":
        body=_json(response.text)
        dialect=body.get("$schema")
        if not isinstance(dialect,str) or not dialect.strip():
            raise CaseFailure("JSON schema recognition requires a nonempty string $schema")
        if isinstance(body.get("definitions"),dict):
            return {"format":"JSON","profile":"definitions","dialect":dialect}
        modern = dialect.rstrip("#") in (
            "https://json-schema.org/draft/2019-09/schema",
            "https://json-schema.org/draft/2020-12/schema")
        if modern and isinstance(body.get("$defs"),dict):
            return {"format":"JSON","profile":"$defs","dialect":dialect}
        raise CaseFailure("JSON document is outside the minimum schema recognition profile; full schema validity is not determined")
    try:
        body=ET.fromstring(response.content,parser=ET.XMLParser(target=SchemaTreeBuilder()))
    except UnsupportedDTD:
        raise CaseFailure("XML DTD processing is disabled; document remains unverified") from None
    except (ET.ParseError,LookupError,ValueError):
        raise CaseFailure("Response could not be parsed as XML") from None
    count=sum(1 for element in body.iter() if element.tag=="{http://docs.oasis-open.org/odata/ns/edm}Schema")
    if not count:
        raise CaseFailure("XML contains no Schema element in the OData EDM namespace")
    return {"format":"XML","profile":"CSDL Schema","schema_elements":count}


def _recommended(uri):
    path=urlsplit(uri).path
    prefix="/redfish/v1/Schemas/"
    if not path.startswith(prefix):
        return False
    name=path[len(prefix):]
    return bool(name) and "/" not in name and "%" not in name and name not in (".","..")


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
    observations = {'declarations': [], 'files': [], 'excluded': [], 'discovery_errors': [], 'blocked': [], 'scope': 'Declared local files and archive members from the advertised JsonSchemas collection'}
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

    errors = observations["discovery_errors"]
    cache = {}
    files = {}
    pages = set()
    descriptors = set()
    edges = set()
    aliases = {}
    failures = []

    def issue(uri, reason):
        item = {'uri': uri, 'reason': reason}
        errors.append(item)


    def fetch(uri, accept='application/json'):
        return _fetch(session, uri, accept, origin, cache)

    def document(uri):
        final, response = fetch(uri)
        return (final, _json(response.text))
    root = _url('/redfish/v1/', host)
    queue = deque()
    scheduled = set()
    try:
        final, body = document(root)
        if not isinstance(body.get('@odata.type'), str) or not re.fullmatch('#ServiceRoot(?:\\.v[0-9]+_[0-9]+_[0-9]+)?\\.ServiceRoot', body['@odata.type']):
            raise CaseFailure('Starting endpoint does not identify ServiceRoot')
        link = body.get('JsonSchemas')
        if not isinstance(link, dict):
            raise CaseFailure('ServiceRoot did not advertise a JsonSchemas collection; no URL was guessed')
        uri = _local(link.get('@odata.id'), final, origin)
        queue.append((uri, 'page'))
        scheduled.add((uri, 'page'))
    except (CaseFailure, ValueError, TypeError) as error:
        issue(root, str(error))
    while queue:
        uri, role = queue.popleft()
        try:
            final, body = document(uri)
            aliases[uri] = final
            visited = pages if role == 'page' else descriptors
            if final in visited:
                continue
            visited.add(final)
            if role == 'page':
                members = body.get('Members')
                if not isinstance(members, list):
                    raise CaseFailure('JsonSchemas collection page has no Members array')
                for index, member in enumerate(members):
                    try:
                        if not isinstance(member, dict):
                            raise ValueError('Member is not an object')
                        target = _local(member.get('@odata.id'), final, origin)
                        if (target, 'descriptor') not in scheduled:
                            scheduled.add((target, 'descriptor'))
                            queue.append((target, 'descriptor'))
                    except (ValueError, TypeError) as error:
                        issue(final, f'Invalid member {index}: {error}')
                for key in ('Members@odata.nextLink', '@odata.nextLink'):
                    if key in body:
                        target = _local(body[key], final, origin)
                        edges.add((final, target))
                        if (target, 'page') not in scheduled:
                            scheduled.add((target, 'page'))
                            queue.append((target, 'page'))
                continue
            locations = body.get('Location')
            if not isinstance(locations, list):
                raise CaseFailure('Schema descriptor has no Location array')
            for index, location in enumerate(locations):
                field = f'Location/{index}'
                if not isinstance(location, dict):
                    issue(final, field + ' is not an object')
                    continue
                if 'PublicationUri' in location:
                    observations['excluded'].append({'source': final, 'field': field + '/PublicationUri', 'uri': location['PublicationUri'], 'reason': 'Publication location is not a declared local file'})
                if not any((key in location for key in ('Uri', 'ArchiveUri', 'PublicationUri'))):
                    issue(final, field + ': no recognizable file location')
                for key in ('Uri', 'ArchiveUri'):
                    if key not in location:
                        continue
                    member = location.get('ArchiveFile') if key == 'ArchiveUri' else None
                    raw = location[key]
                    declaration = {'source': final, 'field': field + '/' + key, 'uri': raw}
                    observations['declarations'].append(declaration)
                    try:
                        target = _local(raw, final, origin)
                        if key == 'ArchiveUri':
                            if not isinstance(member, str) or not member.strip():
                                raise ValueError('ArchiveUri needs an ArchiveFile member name')
                            declaration['archive_file'] = member
                        filename = member if member is not None else urlsplit(target).path
                        kind = filename.rsplit('.', 1)[-1].lower()
                        if kind not in ('json', 'xml'):
                            raise ValueError('Unsupported declared schema filename')
                    except (ValueError, TypeError) as error:
                        issue(final, field + ': ' + str(error))
                        continue
                    declaration.update(resolved_uri=target, kind=kind)
                    files.setdefault((target, member), kind)
        except (CaseFailure, ValueError, TypeError) as error:
            issue(uri, str(error))
    if _has_page_cycle({(aliases.get(a, a), aliases.get(b, b)) for a, b in edges}):
        issue(root, 'JsonSchemas pagination cycle detected')
    if not files and unavailable:
        step.checkpoint("declared_local_files_found").not_executed(unavailable[0])
    else:
        _check(step, "declared_local_files_found", bool(files), len(files), "No supported declarations.", evidence_ids)
    coverage = step.checkpoint("discovery_complete")
    if unavailable:
        coverage.not_executed(unavailable[0])
        ctx.block(unavailable[0])
        step.outcome("Failure", reason=unavailable[0], note="The traversal scope is incomplete.")
    else:
        _check(step, "discovery_complete", not errors,
               {"unread": errors, "excluded": observations["excluded"]},
               errors[0]["reason"] if errors else "Incomplete traversal.", evidence_ids)
        step.outcome("Success", actual={"issues": len(errors)})
    step.finish()
    if not files:
        ctx.not_executed_remaining("No supported file to retrieve.")
        return observations

    step = ctx.step(3)
    step.start()
    acquisition = step.checkpoint("declared_file_acquisition")
    acquisition.start()
    acquired = []
    for (uri, member), kind in files.items():
        target = uri + ("#" + member if member else "")
        result = {"uri": uri, "kind": kind, "acquired": False, "recognized": False}
        observations["files"].append(result)
        accept = "application/json" if kind == "json" else "application/xml"
        before = len(unavailable)
        try:
            final, response = fetch(uri, ARCHIVE_ACCEPT if member is not None else accept)
        except CaseFailure as error:
            result["reason"] = str(error)
            if len(unavailable) == before:
                failures.append(result)
                _observe(acquisition, False, target, result.copy(), evidence_ids[-1:], str(error))
            continue
        result.update(final_uri=final, acquired=True)
        _observe(acquisition, True, target, {"uri": uri, "final_uri": final, "status": 200},
                 response.evidence_ids, "File retrieval failed.")
        acquired.append((result, member, response, target))
    if len(acquired) + len(failures) == len(files):
        acquisition.finish()
        step.outcome("Success", actual={"acquired": len(acquired)})
    else:
        reason = unavailable[-1]
        ctx.block(reason)
        if acquired or failures:
            acquisition.incomplete(reason)
        else:
            acquisition.not_executed(reason)
        step.outcome("Failure", reason=reason, note="Some declared files could not be assessed.")
    step.finish()

    step = ctx.step(4)
    step.start()
    recognition = step.checkpoint("schema_document_recognition")
    dialect = step.checkpoint("recommended_json_schema_dialect")
    recognition.start()
    dialect.start()
    json_count = 0
    preferred = "http://redfish.dmtf.org/schemas/v1/redfish-schema-v1.json"
    for result, member, response, target in acquired:
        kind = result["kind"]
        ids = response.evidence_ids
        try:
            if member is not None:
                result["archive_file"] = member
                response = _archive_member(response, result["final_uri"], member, kind)
            result.update(_recognize(response, kind))
            result["recognized"] = True
        except ArchiveUnsupported as error:
            result.update(blocked=True, reason=str(error))
            observations["blocked"].append(result)
            ctx.block(str(error))
            continue
        except CaseFailure as error:
            result["reason"] = str(error)
            failures.append(result)
        _observe(recognition, result["recognized"], target, result.copy(), ids,
                 result.get("reason", "Unrecognized schema document."))
        if result["recognized"] and kind == "json":
            json_count += 1
            actual = result["dialect"]
            fields = dict(target_id=target, actual=actual, expected=preferred, evidence_ids=ids)
            if actual == preferred:
                dialect.observe("PASS", **fields)
            else:
                dialect.observe("C-PASS", note=f"{target} uses {actual}. Document recognition passed despite the nonpreferred dialect.", **fields)
    blocked = observations["blocked"]
    if len(acquired) == len(blocked):
        recognition.not_executed("No supported document available.")
    elif blocked or len(acquired) < len(files):
        recognition.incomplete("Some documents were unavailable.")
    else:
        recognition.finish()
    if json_count:
        dialect.finish()
    else:
        dialect.skip("No recognized JSON schema to assess.")
    if (blocked or unavailable) and not failures:
        step.checkpoint("all_declared_files_verified").not_executed("File verification was blocked.")
    else:
        _check(step, "all_declared_files_verified", not failures, {"files": len(files), "failures": len(failures)},
               "At least one declared file failed verification.", evidence_ids)
    if blocked:
        step.outcome("Failure", reason=blocked[0]["reason"], note="The archive format prevents full verification.")
    else:
        step.outcome("Success")
    step.finish()

    step = ctx.step(5)
    step.start()
    recommended = []
    for result in observations['files']:
        result['recommended_entry'] = result['recognized'] and 'archive_file' not in result and (_recommended(result['uri']) or _recommended(result['final_uri']))
        if result['recommended_entry']:
            recommended.append(result['uri'])
    observations['recommended_entries'] = recommended
    observations['discovery_complete'] = not errors
    note = 'No verified advertised /redfish/v1/Schemas/<SchemaFile> entry was found. DSP0266 1.25.0 section 6.7 Table 4 marks this entry Required=No (should support). The recommendation check is accepted as C-PASS; other declared local locations are evaluated independently. This does not prove that the /Schemas/ entry is absent.' if not recommended else None
    assessment = step.checkpoint("recommended_schemas_endpoint_assessment")
    assessment.start()
    if recommended:
        assessment.observe("PASS", actual=recommended, evidence_ids=evidence_ids)
    else:
        assessment.observe("C-PASS", actual=[], note=note, evidence_ids=evidence_ids)
    assessment.finish()
    if (blocked or unavailable) and not failures:
        step.checkpoint("complete_local_file_verification").not_executed("Verification was blocked.")
    else:
        _check(step, "complete_local_file_verification", not errors and not failures,
               {"discovery_errors": errors, "files": observations["files"]},
               "Discovery or file verification failed.", evidence_ids)
    step.outcome("Success")
    step.finish()
    return observations
