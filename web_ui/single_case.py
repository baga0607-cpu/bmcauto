"""Repository imports and independent Plan scripts. Reading metadata never runs code."""
import ast
import inspect
import hashlib
import json
import logging
import math
import shutil
import sys
import tempfile
import uuid
from dataclasses import dataclass
from types import ModuleType, SimpleNamespace
from taipei_time import TAIPEI
from datetime import datetime, timezone
from pathlib import Path
from flask import jsonify, request
from models import RepositoryHistory, RepositoryCase, RepositoryFolder, RepositoryFolderCase, TestCase, TaskTestCase
import plan_state as ps
import repository_tree as rt
import case_order as co
import case_history as ch
from plan_history import action_item, import_case_values, operation_targets, record_case_import
from models import CaseHistoryEntry


def metadata(source, *, authoring=False):
    tree = ast.parse(source)
    declarations = [node for node in tree.body if isinstance(node, ast.Assign)
                    and any(isinstance(t, ast.Name) and t.id == 'TEST_CASE' for t in node.targets)]
    if len(declarations) != 1:
        raise ps.StateError('Declare one literal TEST_CASE dictionary')
    try:
        meta = ast.literal_eval(declarations[0].value)
        json.dumps(meta, allow_nan=False)
    except (ValueError, TypeError) as error:
        raise ps.StateError('TEST_CASE must contain literal JSON-compatible values') from error
    if not isinstance(meta, dict) or not isinstance(meta.get('name'), str) or not meta['name'].strip():
        raise ps.StateError('TEST_CASE.name must be nonempty text')
    if len(meta['name']) > 255:
        raise ps.StateError('Test Case name is too long')
    if not isinstance(meta.get('description', ''), str):
        raise ps.StateError('TEST_CASE.description must be text')
    if 'automation' in meta and meta['automation'] not in ('automatic','semi_automatic','manual'):
        raise ps.StateError('TEST_CASE.automation must be automatic, semi_automatic or manual.')
    meta.setdefault('automation','unclassified')
    for key in ('created_at', 'modified_at'):
        if key in meta:
            meta[key] = normalize_source_time(meta[key], key)
    if meta.get('created_at') and meta.get('modified_at') and meta['modified_at'] < meta['created_at']:
        raise ps.StateError('TEST_CASE.modified_at cannot precede created_at.')
    if 'modify_from' in meta:
        meta['modify_from'] = normalize_source_time(meta['modify_from'], 'modify_from')
    if 'change_summary' in meta:
        summary = meta['change_summary']
        if not isinstance(summary, list) or any(not isinstance(x, str) or not x.strip() for x in summary):
            raise ps.StateError('TEST_CASE.change_summary must be a list of nonblank strings.')
    parameters = meta.get('parameters', {})
    if not isinstance(parameters, dict):
        raise ps.StateError('TEST_CASE.parameters must be a dictionary')
    for key, spec in parameters.items():
        if not isinstance(key, str) or not key.strip('_ ') or not isinstance(spec, dict) or spec.get('type') not in ('string', 'integer', 'number', 'boolean'):
            raise ps.StateError('Each parameter needs a string key and a supported type')
        if 'default' not in spec:
            raise ps.StateError(f'Parameter {key} needs a default value')
        if 'label' in spec:
            if authoring:
                raise ps.StateError(f'Parameter {key}: remove label and use description and reference.')
            # Read stored sources without exposing retired display text or rewriting files.
            del spec['label']
        for field in ('description', 'reference'):
            if field in spec and not isinstance(spec[field], str):
                raise ps.StateError(f'Parameter {key}.{field} must be text')
    validate_settings(meta, {key: spec['default'] for key, spec in parameters.items()})
    functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'execute']
    if len(functions) != 1:
        raise ps.StateError('Define one synchronous execute(client, context=None) function')
    args = functions[0].args
    names = [arg.arg for arg in args.posonlyargs + args.args]
    if not names or names[0] != 'client' or 'context' not in names:
        raise ps.StateError('execute must accept client and context')
    # Required extra arguments would make the declared runtime interface unusable.
    required = names[:len(names) - len(args.defaults)]
    if any(name not in ('client', 'context', 'preset') for name in required) or any(default is None for default in args.kw_defaults):
        raise ps.StateError('execute has unsupported required arguments')
    return meta


def normalize_source_time(value, key):
    """Normalize an authored source timestamp for storage and chronological comparison."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise ps.StateError(f'TEST_CASE.{key} must be an ISO timestamp with a timezone.')
    try:
        stamp = datetime.fromisoformat(value.replace('Z', '+00:00'))
        if stamp.utcoffset() is None:
            raise ValueError('Missing timezone')
        return stamp.astimezone(timezone.utc).isoformat(timespec='microseconds')
    except ValueError as error:
        raise ps.StateError(f'TEST_CASE.{key} must be an ISO timestamp with a timezone.') from error


def source_dates(meta):
    return dict(source_created_at=meta.get('created_at'), source_modified_at=meta.get('modified_at'))


def stamp_source_edit(source):
    """Edit only the literal date, preserving authored formatting and comments."""
    tree = ast.parse(source)
    fields = next(node.value for node in tree.body if isinstance(node, ast.Assign)
                  and any(isinstance(t, ast.Name) and t.id == 'TEST_CASE' for t in node.targets))
    raw = source.encode('utf-8')
    lines = raw.splitlines(keepends=True)
    def offset(line, column):
        return sum(map(len, lines[:line-1])) + column
    stamp = repr(datetime.now(TAIPEI).isoformat(timespec='microseconds')).encode()
    for key, value in zip(fields.keys, fields.values):
        if isinstance(key, ast.Constant) and key.value == 'modified_at':
            start, end = offset(value.lineno, value.col_offset), offset(value.end_lineno, value.end_col_offset)
            return (raw[:start] + stamp + raw[end:]).decode()
    start = offset(fields.lineno, fields.col_offset) + 1
    return (raw[:start] + b"'modified_at': " + stamp + b", " + raw[start:]).decode()


def plan_case_metadata(root, tc):
    if not root or tc.script_kind != 'single':
        return {}
    try:
        return metadata(script_file(root,tc).read_text(encoding='utf-8'))
    except (OSError, UnicodeError, SyntaxError, ps.StateError):
        return {}


def source_dates_for_case(root, tc):
    return source_dates(plan_case_metadata(root,tc))


def migrate_modified_at(conn, root):
    """Replace legacy import generations using the independent sources in this workspace."""
    columns = {r[1] for r in conn.execute('PRAGMA table_info(repository_cases)')}
    if 'source_version' in columns:
        conn.execute("""CREATE TABLE repository_cases_new (
            id VARCHAR(36) PRIMARY KEY NOT NULL, name VARCHAR(255) NOT NULL,
            modified_at VARCHAR(50), source_text TEXT NOT NULL)""")
        for identity, name, source in conn.execute('SELECT id,name,source_text FROM repository_cases'):
            try:
                stamp = metadata(source).get('modified_at')
            except (SyntaxError, ValueError, ps.StateError):
                stamp = None
            conn.execute('INSERT INTO repository_cases_new VALUES (?,?,?,?)', (identity,name,stamp,source))
        conn.execute('DROP TABLE repository_cases')
        conn.execute('ALTER TABLE repository_cases_new RENAME TO repository_cases')
    columns = {r[1] for r in conn.execute('PRAGMA table_info(testcases)')}
    if 'source_version' in columns:
        conn.execute('DROP INDEX IF EXISTS uq_testcases_plan_name_version')
        conn.execute('ALTER TABLE testcases RENAME COLUMN source_version TO modified_at')
        conn.execute('UPDATE testcases SET modified_at=NULL')
        if {'script_path', 'script_kind'} <= columns:
            for identity, path in conn.execute("SELECT system_id,script_path FROM testcases WHERE script_kind='single'"):
                case = SimpleNamespace(script_path=path, script_kind='single')
                stamp = source_dates_for_case(root, case)['source_modified_at']
                conn.execute('UPDATE testcases SET modified_at=? WHERE system_id=?', (stamp,identity))


def repository_info(row):
    meta = metadata(row.source_text)
    return dict(id=row.id, name=row.name, modified_at=row.modified_at,
                **source_dates(meta), metadata=meta)


def validate_settings(meta, settings):
    specs = meta.get('parameters', {})
    if not isinstance(settings, dict) or set(settings) != set(specs):
        raise ps.StateError('Supply exactly the declared editable parameters')
    for key, value in settings.items():
        kind = specs[key]['type']
        valid = (kind == 'string' and isinstance(value, str) or
                 kind == 'boolean' and isinstance(value, bool) or
                 kind == 'integer' and type(value) is int or
                 kind == 'number' and type(value) in (int, float) and math.isfinite(value))
        if not valid:
            raise ps.StateError(f'Invalid value for parameter {key}: expected {kind}')
    return settings


def script_file(root, tc):
    base = Path(root).resolve()
    path = base.joinpath(*tc.script_path.split('.'), 'case.py').resolve()
    if not path.is_relative_to(base):
        raise ps.StateError('Invalid Plan script path')
    return path


def automation_for_case(root, tc):
    return plan_case_metadata(root,tc).get('automation','unclassified')

def parameter_count_for_case(root, tc):
    if not root or tc.script_kind != 'single': return 0
    try: return len(metadata(script_file(root,tc).read_text(encoding='utf-8')).get('parameters',{}))
    except (OSError, UnicodeError, SyntaxError, ps.StateError): return 0

def parameter_state_for_case(root, tc):
    if not root or tc.script_kind != 'single':return dict(parameter_count=0,parameters_complete=True,missing_parameters=[])
    try:
        specs=metadata(script_file(root,tc).read_text(encoding='utf-8')).get('parameters',{})
        settings=json.loads(tc.settings_json or '{}')
        missing=[key for key in specs if key not in settings or settings[key] is None or isinstance(settings[key],str) and not settings[key].strip()]
        return dict(parameter_count=len(specs),parameters_complete=not missing,missing_parameters=missing)
    except (OSError,UnicodeError,SyntaxError,ps.StateError,ValueError,TypeError):
        return dict(parameter_count=0,parameters_complete=False,missing_parameters=[])


def definition(root, tc):
    source = script_file(root, tc).read_text(encoding='utf-8')
    meta = metadata(source)
    return dict(**tc.to_dict(), source=source, metadata=meta, **source_dates(meta), settings=json.loads(tc.settings_json or '{}'))


def execute_script(root, module_path, client, context):
    path = Path(root).joinpath(*module_path.split('.')).with_suffix('.py').resolve()
    if not path.is_relative_to(Path(root).resolve()):
        raise ps.StateError('Invalid script path')
    # Read current source on every execution; import caches cannot hide a Plan edit.
    module = ModuleType(module_path)
    module.__file__ = str(path)
    module.__package__ = module_path.rsplit('.', 1)[0]
    previous = sys.modules.get(module_path)
    sys.modules[module_path] = module
    try:
        exec(compile(path.read_text(encoding='utf-8'), str(path), 'exec'), module.__dict__)
        kwargs = {'context': context}
        # Stored Plan copies can still use the earlier single-file entry point.
        if 'preset' in inspect.signature(module.execute).parameters:
            kwargs['preset'] = (context.get('case_settings') or {}).get('preset')
        log = (context or {}).get('log')
        if hasattr(log, 'declare_methods'):
            log.declare_methods(getattr(module, 'TEST_CASE', {}).get('test_method') or [])
        module.execute(client, **kwargs)
    finally:
        if previous is None:
            sys.modules.pop(module_path, None)
        else:
            sys.modules[module_path] = previous


def repository_snapshot(session):
    items = {}
    folders = rt.records(session)
    cases = []
    for folder in folders:
        items[folder['id']] = {key: folder[key] for key in ('folder_path', 'position')}
    for row, folder in session.query(RepositoryCase, RepositoryFolderCase.folder_id).join(
            RepositoryFolderCase, RepositoryFolderCase.repository_id == RepositoryCase.id):
        items[row.id] = dict(name=row.name, folder=items[folder]['folder_path'], version=row.modified_at)
        cases.append(dict(id=row.id, name=row.name, modified_at=row.modified_at, folder_id=folder))
    orders = {f['id']: f['child_order'] for f in folders}
    for (_, identity), position in co.tree_positions(session, 'repository',
            ((f['parent_id'], f['id']) for f in folders), cases, orders, start=0):
        items[identity]['position'] = position
    return items


def import_child_orders(session, plan_id, parents):
    """Read the list order for just the folders involved in a copy."""
    if plan_id is None:
        scope = 'repository'
        folders = session.query(rt.Node.parent_id, rt.Node.folder_id).filter(
            rt.Node.parent_id.in_(parents)).order_by(rt.Node.position, rt.Node.folder_id)
        records = session.query(RepositoryFolderCase.folder_id, RepositoryCase.id,
            RepositoryCase.name, RepositoryCase.modified_at).join(RepositoryCase,
            RepositoryCase.id == RepositoryFolderCase.repository_id).filter(RepositoryFolderCase.folder_id.in_(parents))
        cases = [dict(folder_id=f, id=i, name=n, modified_at=m) for f,i,n,m in records]
    else:
        scope = 'plan:'+plan_id
        def in_parents(column):
            condition = column.in_(parents)
            return condition | column.is_(None) if None in parents else condition
        folders = session.query(ps.PlanFolder.parent_id, ps.PlanFolder.id).filter(
            ps.PlanFolder.plan_id == plan_id, in_parents(ps.PlanFolder.parent_id)
        ).order_by(ps.PlanFolder.position, ps.PlanFolder.id)
        rows = session.query(TestCase).filter(TestCase.plan_id == plan_id, in_parents(TestCase.folder_id))
        cases = [dict(folder_id=r.folder_id, id=r.system_id, name=r.configured_name, modified_at=r.modified_at) for r in rows]
    children = co.ordered_children(session, scope, folders, cases, co.tree_orders(session, scope))
    return {parent: ['folder:'+i if kind=='Folder' else i for kind,i in items]
            for parent, items in children.items()}


def ordered_import_selection(session, source_plan, parents_by_key):
    parents = set(parents_by_key.values())
    if len(parents) == 1:
        root = next(iter(parents))
    else:
        root = None if source_plan else rt.ROOT
        model = ps.PlanFolder if source_plan else rt.Node
        for parent in list(parents):
            while parent != root:
                parent = ps.require(session, model, parent).parent_id
                if parent in parents:
                    break
                parents.add(parent)
    children = import_child_orders(session, source_plan, list(parents))
    def walk(parent):
        for key in children.get(parent, ()):
            if key in parents_by_key:
                yield key
            elif key.startswith('folder:') and key[7:] in parents:
                yield from walk(key[7:])
    return list(walk(root))


def preserve_import_order(session, source_plan, target_plan, folder_copies, new_keys):
    if not folder_copies or not new_keys:
        return
    source = import_child_orders(session, source_plan, list(folder_copies))
    target = import_child_orders(session, target_plan, list(folder_copies.values()))
    appended_by_folder = {}
    for src, dest in folder_copies.items():
        appended_by_folder.setdefault(dest, []).extend(new_keys[key] for key in source.get(src, ()) if key in new_keys)
    for dest, appended in appended_by_folder.items():
        if appended:
            current = target[dest]
            added = set(appended)
            order = [key for key in current if key not in added] + appended
            if order != current:
                co.save(session, 'plan:'+target_plan, dest, order, tree=True)


def register(app, runtime):
    def definition_response(payload):
        # The parameter editor follows declaration order, not Flask's sorted JSON keys.
        return app.response_class(app.json.dumps(payload, sort_keys=False), mimetype='application/json')

    def record_activity(session, operation, changes):
        session.add(RepositoryHistory(recorded_at=datetime.now(timezone.utc).isoformat(),
                    operator=request.environ.get('REMOTE_USER'), operation=operation,
                    changes=json.dumps(changes, ensure_ascii=False)))

    def record_replacements(session, files, changes):
        identities = [file['repository_id'] for file in files]
        groups = {identity: [] for identity in identities}
        direct = {c['item']: c for c in changes if c['item'] in groups}
        # A single rename may shift neighbours. In a name-matched batch the
        # only possible shifts are among siblings tied on their natural name key.
        def order_group(record):
            return record['folder'], tuple(co.natural_key(record['name']))
        destinations = {order_group(c['after']): identity for identity, c in direct.items()}
        for change in changes:
            if change['item'] not in groups:
                record = change['after']
                owner = identities[0] if len(identities) == 1 else destinations[order_group(record)]
                change.pop('direct', None)
                groups[owner].append(change)
        for identity, neighbours in groups.items():
            change = direct[identity]
            change['direct'] = True
            entry = [change, *neighbours]
            summaries = [action_item('Test Case', c['item'], c['before'], c['after']) for c in entry]
            summaries[0]['case_history'] = dict(repository_id=identity, through=change['after']['version'])
            change['changed_items'] = summaries
            record_activity(session, 'replace', entry)

    def route(rule, methods):
        def decorate(fn):
            def handle(**kwargs):
                session = ps.request_session(runtime['DbSession'])
                try:
                    if fn.__name__.startswith('repository_'):
                        ps.begin_write(session);rt.ensure(session)
                    data = request.get_json(silent=True) or {}
                    audit = fn.__name__.startswith('repository_') and request.method != 'GET' and fn.__name__ not in ('repository_inspect', 'repository_activity')
                    before = repository_snapshot(session) if audit else {}
                    result=fn(session, data, **kwargs)
                    if audit:
                        session.flush()
                        after = repository_snapshot(session)
                        changes = [dict(item=i, before=before.get(i), after=after.get(i))
                                   for i in sorted(before.keys() | after.keys()) if before.get(i) != after.get(i)]
                        targets = operation_targets(kwargs, data)
                        for change in changes:
                            if change['item'] in targets:
                                change['direct'] = True
                        for identity in before.keys() - after.keys():
                            if 'version' in before[identity]:
                                ch.archive(session, identity, before[identity]['version'], data.get('reason'))
                        if fn.__name__ == 'repository_replace_many':
                            record_replacements(session, data['files'], changes)
                        elif changes:
                            sort = fn.__name__ == 'repository_resort'
                            moving = fn.__name__ == 'repository_case_move' or data.get('action') == 'move' or (
                                fn.__name__ == 'repository_folder_modify' and 'name' not in data and request.method == 'PATCH')
                            subjects = sorted(targets) if sort else [change['item'] for change in changes]
                            summaries = []
                            for identity in subjects:
                                record = after.get(identity) or before[identity]
                                kind = 'Folder' if 'folder_path' in record else 'Test Case'
                                summaries.append(dict(item=record['folder_path'],kind=kind) if sort else
                                    action_item(kind,identity,before.get(identity),after.get(identity),moving=moving))
                            is_delete = request.method == 'DELETE' or (fn.__name__ == 'repository_batch' and data.get('action') == 'delete')
                            reason = data.get('reason')
                            if is_delete and isinstance(reason, str) and reason.strip():
                                changes[0]['deletion_reason'] = reason.strip()
                            changes[0]['action_items' if sort else 'changed_items'] = summaries
                            operation = data.get('action') if fn.__name__ == 'repository_batch' else fn.__name__.removeprefix('repository_')
                            record_activity(session, operation, changes)
                    session.commit()
                    return result
                except (SyntaxError, UnicodeError) as error:
                    session.rollback()
                    return jsonify(error=f'Invalid Python source: {error}'), 400
                except Exception as error:
                    session.rollback()
                    return jsonify(error=str(error)), error.code if isinstance(error, ps.StateError) else 500
                finally:
                    session.close()
            app.add_url_rule(rule, fn.__name__, handle, methods=methods)
            return fn
        return decorate

    @route('/api/repository/testcases', ['GET'])
    def repository_list(s, data):
        return jsonify(co.arrange(s,'repository',[dict(**repository_info(row),
                             folder_id=(s.get(RepositoryFolderCase,row.id).folder_id if s.get(RepositoryFolderCase,row.id) else None))
                        for row in s.query(RepositoryCase).order_by(RepositoryCase.modified_at.desc())]))

    @route('/api/repository/testcases', ['POST'])
    def repository_import(s, data):
        source = data.get('source')
        if not isinstance(source, str) or not source.strip():
            raise ps.StateError('Provide Python source from a .py file')
        meta = metadata(source, authoring=True)
        folder = ps.require(s, RepositoryFolder, data.get('folder_id') or rt.ROOT)
        existing = (s.query(RepositoryCase).join(RepositoryFolderCase)
                    .filter(RepositoryFolderCase.folder_id == folder.id, RepositoryCase.source_text == source)
                    .order_by(RepositoryCase.id).first())
        if existing:
            return jsonify(id=existing.id, name=existing.name, modified_at=existing.modified_at,
                           already_exists=True, **source_dates(meta))
        row = RepositoryCase(id=str(uuid.uuid4()), name=meta['name'].strip(),
                             modified_at=meta.get('modified_at'), source_text=source)
        s.add(row); s.flush()
        ch.capture(s, row, meta, 'import')
        s.add(RepositoryFolderCase(repository_id=row.id,folder_id=folder.id))
        s.flush()
        return jsonify(id=row.id, name=row.name, modified_at=row.modified_at, **source_dates(meta)), 201

    @route('/api/repository/testcases/<repository_id>', ['GET'])
    def repository_read(s, data, repository_id):
        row=ps.require(s,RepositoryCase,repository_id)
        return definition_response(dict(**repository_info(row), source=row.source_text))

    @route('/api/repository/testcases/<repository_id>', ['DELETE'])
    def repository_remove(s, data, repository_id):
        row = ps.require(s, RepositoryCase, repository_id)
        if data.get('confirm') is not True:
            raise ps.StateError('Confirm removal of this Repository Test Case.')
        # Plan files/settings are independent copies, not children of this row.
        s.query(RepositoryFolderCase).filter_by(repository_id=row.id).delete()
        s.delete(row)
        s.flush()
        return jsonify(status='ok', id=repository_id)

    @route('/api/repository/inspect', ['POST'])
    def repository_inspect(s, data):
        if not isinstance(data.get('source'), str):
            raise ps.StateError('Provide Python source')
        return definition_response(dict(metadata=metadata(data['source'], authoring=True)))

    @route('/api/repository/folders', ['GET'])
    def repository_folders(s,data):return jsonify(rt.records(s))

    @route('/api/repository/folders', ['POST'])
    def repository_folder_create(s,data):return jsonify(rt.create(s,data)),201

    @route('/api/repository/folders/<folder_id>', ['PATCH','DELETE'])
    def repository_folder_modify(s,data,folder_id):
        if request.method=='DELETE':return jsonify(rt.remove(s,folder_id,data))
        return jsonify(rt.change(s,folder_id,data))

    @route('/api/repository/batch', ['POST'])
    def repository_batch(s,data):return jsonify(rt.batch(s,data))

    @route('/api/repository/folders/<folder_id>/resort', ['POST'])
    def repository_resort(s,data,folder_id):
        rt.resort(s,folder_id)
        return jsonify(status='ok')

    @route('/api/repository/testcases/<repository_id>/folder', ['PUT'])
    def repository_case_move(s,data,repository_id):
        rt.move_cases(s,[repository_id],data)
        s.flush();return jsonify(status='ok')

    @route('/api/repository/activity', ['POST'])
    def repository_activity(s, data):
        # Older open tabs may still send interaction notifications.
        return jsonify(status='ok')

    @route('/api/repository/history', ['GET'])
    def repository_history(s, data):
        rows = s.query(RepositoryHistory).order_by(RepositoryHistory.id.desc())
        archived = {(identity, version): reason for identity, version, reason in
                    s.query(CaseHistoryEntry.repository_id, CaseHistoryEntry.modified_at, CaseHistoryEntry.deletion_reason)
                    .filter(CaseHistoryEntry.deleted_at.isnot(None), CaseHistoryEntry.deletion_reason.isnot(None))}
        entries = []
        for row in rows:
            changes = json.loads(row.changes)
            items = changes[0].pop('action_items', None) if changes else None
            changed = changes[0].pop('changed_items', None) if changes else None
            reason = changes[0].pop('deletion_reason', None) if changes else None
            if not reason:
                # Older operations stored the reason only on the deleted case revision.
                reasons = {archived.get((change['item'], change['before']['version'] or ''))
                           for change in changes if not change.get('after') and 'version' in (change.get('before') or {})}
                if len(reasons) == 1:
                    reason = reasons.pop()
            entry = dict(time=row.recorded_at, operator=row.operator, operation=row.operation, changes=changes)
            if items is not None:
                entry['action_items'] = items
            if changed is not None:
                entry['changed_items'] = changed
            if reason:
                entry['deletion_reason'] = reason
            entries.append(entry)
        return jsonify(entries)

    @route('/api/repository/case-histories', ['GET'])
    def case_history_directory(s, data):
        rows = s.query(CaseHistoryEntry.repository_id, CaseHistoryEntry.name, CaseHistoryEntry.deleted_at
                       ).order_by(CaseHistoryEntry.repository_id, CaseHistoryEntry.modified_at)
        cases = {}
        for identity, name, deleted in rows:
            case = cases.setdefault(identity, dict(id=identity, names=[]))
            if name not in case['names']:
                case['names'].append(name)
            case.update(name=name, deleted=bool(deleted))
        return jsonify(list(cases.values()))

    @route('/api/repository/testcases/<repository_id>/history', ['GET'])
    def case_timeline(s, data, repository_id):
        through = request.args.get('through')
        if through:
            through = normalize_source_time(through, 'modified_at')
        return jsonify(ch.timeline(s, repository_id, through=through))

    @route('/api/plans/<plan_id>/testcases/<tc_id>/history', ['GET'])
    def plan_case_history(s, data, plan_id, tc_id):
        tc = ps.require(s, TestCase, tc_id)
        if tc.plan_id != plan_id or tc.script_kind != 'single':
            raise ps.StateError('Test Case is unavailable in this Plan.', 404)
        records = ch.timeline(s, tc.repository_id)
        source = script_file(runtime['MAIN_PROGRAM_DIR'], tc).read_text(encoding='utf-8')
        latest = ch.entries(s, tc.repository_id).order_by(None).order_by(CaseHistoryEntry.modified_at.desc()).first()
        return jsonify(entries=records, adopted=metadata(source).get('modified_at'), case_note=tc.case_note,
                       diff=ch.diff(source, latest.source))

    @route('/api/repository/testcases/<repository_id>/replacement-preview', ['POST'])
    def replacement_preview(s, data, repository_id):
        row = ps.require(s, RepositoryCase, repository_id)
        meta = validate_replacement(row, data.get('source'))
        return jsonify(metadata=meta, diff=ch.diff(row.source_text, data['source']))

    @route('/api/repository/testcases/<repository_id>', ['PUT'])
    def repository_replace(s, data, repository_id):
        row = ps.require(s, RepositoryCase, repository_id)
        if 'previous_modified_at' not in data or data['previous_modified_at'] != row.modified_at:
            raise ps.StateError('The Test Case changed. Reopen the replacement dialog.', 409)
        source = data.get('source')
        meta = validate_replacement(row, source)
        apply_replacement(s, row, source, meta)
        return jsonify(id=row.id, name=row.name, modified_at=row.modified_at)

    def apply_replacement(s, row, source, meta):
        row.name, row.source_text, row.modified_at = meta['name'].strip(), source, meta['modified_at']
        ch.capture(s, row, meta, 'replace')

    def validate_replacement(row, source, meta=None):
        if not isinstance(source, str):
            raise ps.StateError('Choose a Python file.')
        if source == row.source_text:
            raise ps.StateError('Replacement rejected: the Python source is identical to the current Test Case.', 409)
        if meta is None:
            meta = metadata(source, authoring=True)
        stamp = meta.get('modified_at')
        if not stamp or (row.modified_at and stamp <= row.modified_at):
            raise ps.StateError('Update TEST_CASE.modified_at to a later modification time.', 409)
        if 'modify_from' not in meta or meta['modify_from'] != row.modified_at:
            raise ps.StateError(f"Base mismatch: modify_from={meta.get('modify_from')}; current modified_at={row.modified_at}.", 409)
        if not meta.get('change_summary'):
            raise ps.StateError('Provide at least one change_summary item.')
        return meta

    def replacement_items(s, data, confirming=False):
        files = data.get('files') if isinstance(data, dict) else None
        if not isinstance(files, list) or not files:
            raise ps.StateError('Choose one or more Python files.')
        scope = data.get('case_ids', [])
        if not isinstance(scope, list) or not all(isinstance(i, str) and i for i in scope):
            raise ps.StateError('Invalid Repository Case selection.')
        candidates = s.query(RepositoryCase)
        if scope:
            candidates = candidates.filter(RepositoryCase.id.in_(scope))
        items, by_target = [], {}
        for file in files:
            filename = file.get('filename') if isinstance(file, dict) else None
            item = dict(filename=filename)
            items.append(item)
            try:
                if not isinstance(filename, str) or not filename.lower().endswith('.py'):
                    raise ps.StateError('Choose a .py file.')
                source = file.get('source')
                if not isinstance(source, str):
                    raise ps.StateError('Provide Python source from a .py file.')
                meta = metadata(source, authoring=True)
                item['metadata'] = meta
                if len(files) == 1 and len(scope) == 1 and file.get('repository_id') == scope[0]:
                    row = ps.require(s, RepositoryCase, scope[0])
                else:
                    name = meta['name'].strip()
                    matches = candidates.filter_by(name=name).limit(2).all()
                    if not matches:
                        raise ps.StateError(f'No matching Repository Case for "{name}" in this scope.')
                    if len(matches) > 1:
                        raise ps.StateError(f'Multiple Repository Cases match "{name}". Select the intended Case.')
                    row = matches[0]
                item.update(repository_id=row.id, current_name=row.name, previous_modified_at=row.modified_at)
                by_target.setdefault(row.id, []).append(item)
                if confirming and (file.get('repository_id') != row.id or 'previous_modified_at' not in file
                                   or file['previous_modified_at'] != row.modified_at):
                    raise ps.StateError('Repository Case changed. Preview the files again.', 409)
                if not confirming:
                    item['diff'] = ch.diff(row.source_text, source)
                validate_replacement(row, source, meta)
            except (SyntaxError, UnicodeError) as error:
                item['error'] = f'Invalid Python source: {error}'
            except ps.StateError as error:
                item['error'] = str(error)
        for matches in by_target.values():
            if len(matches) > 1:
                for item in matches:
                    item['error'] = 'Multiple files target the same Repository Case.'
        return items

    @route('/api/repository/replacements/preview', ['POST'])
    def replacements_preview(s, data):
        items = replacement_items(s, data)
        return jsonify(items=items, valid=all('error' not in item for item in items))

    @route('/api/repository/replacements/confirm', ['POST'])
    def repository_replace_many(s, data):
        # The route wrapper holds BEGIN IMMEDIATE across validation, all writes and audit.
        items = replacement_items(s, data, confirming=True)
        for item in items:
            if 'error' in item:
                raise ps.StateError(f"{item['filename']}: {item['error']}", 409)
        for item, file in zip(items, data['files']):
            row = ps.require(s, RepositoryCase, item['repository_id'])
            apply_replacement(s, row, file['source'], item['metadata'])
        return jsonify(count=len(items))

    def copy_case(s,row,plan_id,folder,paths,case_note=""):
        identity=str(uuid.uuid4());meta=metadata(row.source_text)
        tc=TestCase(system_id=identity,display_name=row.name,case_note=case_note,plan_id=plan_id,
                    script_path=f'testcase_database.scripts.{identity}',script_kind='single',repository_id=row.id,
                    modified_at=row.modified_at,settings_json=json.dumps({k:v['default'] for k,v in meta.get('parameters',{}).items()}),settings_revision=0)
        if folder is None: tc.position=s.query(TestCase).filter_by(plan_id=plan_id,folder_id=None).count()
        s.add(tc);s.flush();ps.assign_folder(s,tc,folder)
        path=script_file(runtime['MAIN_PROGRAM_DIR'],tc)
        path.parent.mkdir(parents=True,exist_ok=False);paths.append(path)
        path.write_bytes(row.source_text.encode('utf-8'))
        return tc

    def remove_copies(paths):
        for path in reversed(paths):
            path.unlink(missing_ok=True);path.parent.rmdir()

    def repository_source_path(s, row):
        member = s.get(RepositoryFolderCase, row.id)
        if member is None:
            rt.ensure(s)
            member = ps.require(s, RepositoryFolderCase, row.id)
        folders = s.info.setdefault('import_repository_paths', {})
        if member.folder_id not in folders:
            folders[member.folder_id] = '/'.join(rt.path(s, member.folder_id))
        return folders[member.folder_id]+'/'+row.name

    @route('/api/plans/<plan_id>/repository/testcases', ['POST'])
    def repository_add_to_plan(s,data,plan_id):
        s.info['plan_import_origin'] = {'type': 'repository'}
        ps.unlocked(s,plan_id);row=ps.require(s,RepositoryCase,data.get('repository_id'))
        if s.query(TestCase).filter_by(plan_id=plan_id,normalized_name=row.name.casefold(),note_key='').first():
            raise ps.StateError('A Test Case with this name already exists in the Plan',409)
        folder=ps.resolve_folder(s,plan_id,data);paths=[]
        try:
            tc=copy_case(s,row,plan_id,folder,paths)
            record_case_import(s, tc, repository_source_path(s, row))
            s.commit()
        except Exception:
            s.rollback();remove_copies(paths);raise
        return jsonify(tc.to_dict()),201

    @route('/api/plans/<plan_id>/repository/folders/<folder_id>', ['POST'])
    def repository_folder_add_to_plan(s,data,plan_id,folder_id):
        s.info['plan_import_origin'] = {'type': 'repository'}
        ps.unlocked(s,plan_id);source_folder=ps.require(s,RepositoryFolder,folder_id)
        rows=s.query(RepositoryCase).join(RepositoryFolderCase,RepositoryFolderCase.repository_id==RepositoryCase.id).filter(RepositoryFolderCase.folder_id.in_(rt.subtree(s,folder_id))).order_by(RepositoryCase.modified_at.desc()).all()
        names={tc.normalized_name for tc in s.query(TestCase).filter_by(plan_id=plan_id,note_key='')}
        added=[];skipped=[];paths=[]
        try:
            destinations={}
            existing_folders={f.id for f in s.query(ps.PlanFolder.id).filter_by(plan_id=plan_id)}
            new_keys={}
            base=rt.path(s,folder_id)
            for identity in rt.subtree(s,folder_id):
                segments=rt.path(s,identity)[len(base)-1:]
                destinations[identity]=ps.resolve_folder(s,plan_id,{'folder_path':segments})
                if destinations[identity].id not in existing_folders:
                    new_keys['folder:'+identity]='folder:'+destinations[identity].id
            folder=destinations[folder_id]
            for row in rows:
                if row.name.casefold() in names:
                    skipped.append(dict(id=row.id,name=row.name));continue
                names.add(row.name.casefold());added.append(copy_case(s,row,plan_id,destinations[s.get(RepositoryFolderCase,row.id).folder_id],paths))
                record_case_import(s, added[-1], repository_source_path(s, row))
                new_keys[row.id]=added[-1].system_id
            preserve_import_order(s,None,plan_id,{key:f.id for key,f in destinations.items()},new_keys)
            s.commit()
        except Exception:
            s.rollback();remove_copies(paths);raise
        return jsonify(folder_id=folder.id,folder_name=folder.name,added=[tc.to_dict() for tc in added],skipped=skipped),201

    @route('/api/plans/<plan_id>/testcases/<tc_id>/configuration', ['POST'])
    def case_configuration(s, data, plan_id, tc_id):
        ps.begin_write(s)
        ps.unlocked(s, plan_id)
        tc = ps.require(s, TestCase, tc_id)
        if tc.plan_id != plan_id or tc.script_kind != 'single':
            raise ps.StateError('Single-file Plan Test Case not found.', 404)
        if data.get('settings_revision') != tc.settings_revision:
            raise ps.StateError('The configuration changed. Refresh the Plan.', 409)
        note = data.get('case_note')
        if not isinstance(note, str) or len(note.strip()) > 255:
            raise ps.StateError('Enter a Test Case note of up to 255 characters.')
        note = note.strip()
        duplicate = data.get('duplicate') is True
        if not duplicate and note == tc.case_note:
            return jsonify(tc.to_dict())
        same = s.query(TestCase).filter_by(plan_id=plan_id, normalized_name=tc.normalized_name,
                                           note_key=note.casefold(), modified_at=tc.modified_at)
        if not duplicate:
            same = same.filter(TestCase.system_id != tc_id)
        if same.first():
            raise ps.StateError('This name, Test Case note and version already exist in the Plan.', 409)
        if duplicate:
            source = script_file(runtime['MAIN_PROGRAM_DIR'], tc).read_bytes().decode('utf-8')
            row = SimpleNamespace(id=tc.repository_id, name=tc.display_name, modified_at=tc.modified_at, source_text=source)
            paths = []
            try:
                copied = copy_case(s, row, plan_id, tc.folder_obj, paths, note)
                copied.settings_json = tc.settings_json
                s.commit()
            except Exception:
                s.rollback()
                remove_copies(paths)
                raise
            return jsonify(copied.to_dict()), 201
        tc.case_note = note
        tc.settings_revision += 1
        for member in s.query(TaskTestCase).filter_by(testcase_id=tc_id):
            if (member.executed_at or member.result_json or member.manual_override_json or member.log_text
                    or member.api_log_text or member.status in ('Passed', 'Failed', 'Block', 'CP', 'C-PASS')):
                member.mark_for_retest('Case Note Modified')
        return jsonify(tc.to_dict())

    def source_with_lf(text):
        return text.replace('\r\n', '\n').replace('\r', '\n')

    @route('/api/plans/<plan_id>/case-versions', ['GET'])
    def plan_case_versions(s, data, plan_id):
        plan = ps.require(s, ps.ProjectPlan, plan_id)
        results = []
        for tc in co.plan_rows(s, plan_id, plan.testcases):
            item = dict(id=tc.system_id, repository_id=tc.repository_id, name=tc.configured_name, case_note=tc.case_note, plan_modified=None, repository_modified=None, status='Unavailable')
            results.append(item)
            if tc.script_kind != 'single':
                continue
            try:
                source = script_file(runtime['MAIN_PROGRAM_DIR'], tc).read_text(encoding='utf-8')
                meta = metadata(source)
                item['plan_modified'] = meta.get('modified_at')
                reference = s.get(RepositoryCase, tc.repository_id) if tc.repository_id else None
                history = ch.entries(s, tc.repository_id).with_entities(
                    CaseHistoryEntry.modified_at, CaseHistoryEntry.kind, CaseHistoryEntry.deleted_at).all()
                local = item['plan_modified']
                item['has_history'] = bool(history)
                item['history_complete'] = bool(local and any(stamp == local for stamp, _, _ in history))
                item['pending_count'] = sum(1 for stamp, kind, _ in history if local and stamp > local and kind == 'replace')
                if history and history[-1].deleted_at:
                    item.update(status='Source deleted', repository_modified=history[-1].modified_at or None)
                    continue
                if reference is None:
                    item['status'] = 'Not in repository'
                    continue
                local = item['plan_modified']
                remote = item['repository_modified'] = reference.modified_at
                if local and remote:
                    if remote > local:
                        item['status'] = 'Repository update available'
                    elif local > remote:
                        item['status'] = 'Plan source modified'
                    elif source == source_with_lf(reference.source_text):
                        item['status'] = 'Up to date' if tc.display_name == reference.name else 'Repository name update available'
                    else:
                        item['status'] = 'Different source'
            except (OSError, UnicodeError, SyntaxError, ps.StateError):
                continue
        return jsonify(results)

    def overwrite_source(s, tc, path, previous_source, source, settings):
        overwrites = s.info.setdefault('plan_import_overwrites', {})
        overwrites[tc.system_id] = previous_source != source or overwrites.get(tc.system_id, False)
        reasons = []
        if json.loads(tc.settings_json or '{}') != settings:
            reasons.append('Parameter Modified')
        if previous_source != source:
            reasons.append('Case Modified')
        tc.settings_revision=(tc.settings_revision or 0)+1
        for membership in s.query(TaskTestCase).filter_by(testcase_id=tc.system_id):
            if membership.executed_at or membership.result_json or membership.manual_override_json or membership.status in ('Passed','Failed','Block','CP','C-PASS'):
                membership.mark_for_retest(*(reasons or ['Case Overwritten']))
        path.write_bytes(source.encode('utf-8'))

    @dataclass
    class PlanUpdate:
        tc: TestCase
        reference: RepositoryCase
        path: Path
        previous: str
        local_version: str
        settings: dict
        summary: list

        def token(self):
            tc, ref = self.tc, self.reference
            state = [tc.plan_id, tc.system_id, tc.display_name, tc.case_note, self.previous,
                     tc.settings_revision, tc.settings_json, ref.id, ref.name, ref.modified_at, ref.source_text]
            return hashlib.sha256(json.dumps(state, ensure_ascii=False).encode('utf-8')).hexdigest()

        def preview(self):
            tc, ref = self.tc, self.reference
            return dict(id=tc.system_id, name=tc.configured_name, repository_id=ref.id, case_note=tc.case_note,
                        new_name=f'{ref.name}_{tc.case_note}' if tc.case_note else ref.name,
                        plan_modified=self.local_version, repository_modified=ref.modified_at,
                        diff=ch.diff(self.previous, ref.source_text), change_summary=self.summary,
                        preview_token=self.token())

    def prepare_plan_update(s, data, plan_id, tc_id):
        tc = ps.require(s, TestCase, tc_id)
        if tc.plan_id != plan_id or tc.script_kind != 'single':
            raise ps.StateError('Test Case is unavailable in this Plan.', 404)
        reference = ps.require(s, RepositoryCase, tc.repository_id)
        path = script_file(runtime['MAIN_PROGRAM_DIR'], tc)
        previous = path.read_bytes().decode('utf-8')
        previous_meta = metadata(previous)
        local = previous_meta.get('modified_at')
        remote = reference.modified_at
        if ('case_note' in data and data['case_note'] != tc.case_note):
            raise ps.StateError('The Test Case note changed. Run Check Version again.', 409)
        if (reference.id != data.get('repository_id') or not local or not remote or remote < local
                or local != data.get('plan_modified') or remote != data.get('repository_modified')):
            raise ps.StateError('The versions changed. Run Check Version again.', 409)
        if remote == local:
            # An earlier Update could copy the source but leave the old display name.
            if tc.display_name == reference.name or source_with_lf(previous) != source_with_lf(reference.source_text):
                raise ps.StateError('The versions changed. Run Check Version again.', 409)
        collision = s.query(TestCase).filter_by(plan_id=plan_id, normalized_name=reference.name.strip().casefold(),
                                                note_key=tc.note_key, modified_at=remote)
        if collision.filter(TestCase.system_id != tc_id).first():
            raise ps.StateError('This configuration already has a copy at the repository version.', 409)
        meta = metadata(reference.source_text)
        current = json.loads(tc.settings_json or '{}')
        # Upgrade the RF-01-005 field only when adopting its renamed declaration.
        if (previous_meta['name'].split()[:1] == ['RF-01-005']
                and set(previous_meta.get('parameters', {})) == {'preset'}
                and set(meta.get('parameters', {})) == {'expected_redfish_version'}
                and 'preset' in current):
            current.setdefault('expected_redfish_version', current['preset'])
        settings = {}
        for key, spec in meta.get('parameters', {}).items():
            value = current.get(key, spec['default'])
            try:
                validate_settings({'parameters': {key: spec}}, {key: value})
            except ps.StateError:
                value = spec['default']
            settings[key] = value
        return PlanUpdate(tc, reference, path, previous, local, settings, meta.get('change_summary', []))

    def commit_plan_updates(s, updates):
        s.info['plan_import_origin'] = {'type': 'repository'}
        tempdirs = set()
        staged, replaced = [], []
        try:
            for update in updates:
                tc, ref = update.tc, update.reference
                tc.display_name = ref.name
                if update.local_version == ref.modified_at:
                    tc.settings_revision = (tc.settings_revision or 0) + 1
                    continue
                # Stage on the same volume so publishing and restoring are atomic file renames.
                folder = Path(tempfile.mkdtemp(prefix='.update-', dir=update.path.parent))
                tempdirs.add(folder)
                backup, new = folder/'original.py', folder/'updated.py'
                shutil.copy2(update.path, backup)
                overwrite_source(s, tc, new, update.previous, ref.source_text, update.settings)
                tc.modified_at = ref.modified_at
                tc.settings_json = json.dumps(update.settings, ensure_ascii=False)
                staged.append((new, update.path, backup))
            s.flush()
            for new, path, backup in staged:
                new.replace(path)
                replaced.append((path, backup))
            s.commit()
        except Exception as error:
            recovery = []
            for path, backup in reversed(replaced):
                try:
                    backup.replace(path)
                except OSError:
                    tempdirs.discard(backup.parent)
                    recovery.append(str(backup))
            s.rollback()
            if recovery:
                raise RuntimeError('Update rolled back. File recovery required from '+', '.join(recovery)) from error
            raise
        finally:
            for folder in tempdirs:
                try:
                    (folder/'updated.py').unlink(missing_ok=True)
                    (folder/'original.py').unlink(missing_ok=True)
                    folder.rmdir()
                except OSError:
                    logging.exception('Plan update staging cleanup pending: %s', folder)

    @route('/api/plans/<plan_id>/testcases/<tc_id>/repository-update', ['POST'])
    def update_from_repository(s, data, plan_id, tc_id):
        if data.get('confirm') is not True:
            raise ps.StateError('Confirm the Test Case update.')
        ps.begin_write(s)
        ps.unlocked(s, plan_id)
        update = prepare_plan_update(s, data, plan_id, tc_id)
        remote = update.reference.modified_at
        commit_plan_updates(s, [update])
        return jsonify(id=tc_id, modified_at=remote)

    def prepare_plan_batch(s, data, plan_id, confirming=False):
        ps.begin_write(s)
        ps.unlocked(s, plan_id)
        items = data.get('items')
        if not isinstance(items, list) or not items:
            raise ps.StateError('Select at least one Test Case to update.')
        seen_ids, destinations = set(), set()
        updates = []
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get('id'), str) or not item['id']:
                raise ps.StateError('Provide a Test Case ID for each update.')
            identity = item['id']
            if identity in seen_ids:
                raise ps.StateError('Select each Test Case only once.')
            seen_ids.add(identity)
            if 'case_note' not in item:
                raise ps.StateError('Run Check Version again to verify the Case Note.', 409)
            try:
                update = prepare_plan_update(s, item, plan_id, identity)
            except ps.StateError as error:
                raise ps.StateError(f'{identity}: {error}', error.code) from error
            if confirming and item.get('preview_token') != update.token():
                raise ps.StateError(f'{update.tc.configured_name} changed. Preview the selected updates again.', 409)
            ref = update.reference
            dest = (ref.name.strip().casefold(), update.tc.note_key, ref.modified_at)
            if dest in destinations:
                raise ps.StateError(f'The selected updates would create duplicate copies of {update.tc.configured_name}.', 409)
            destinations.add(dest)
            updates.append(update)
        return updates

    @route('/api/plans/<plan_id>/repository-updates/preview', ['POST'])
    def preview_repository_updates(s, data, plan_id):
        return jsonify(items=[update.preview() for update in prepare_plan_batch(s, data, plan_id)])

    @route('/api/plans/<plan_id>/repository-updates/confirm', ['POST'])
    def batch_update_from_repository(s, data, plan_id):
        if data.get('confirm') is not True:
            raise ps.StateError('Confirm the selected Test Case updates.')
        updates = prepare_plan_batch(s, data, plan_id, confirming=True)
        commit_plan_updates(s, updates)
        return jsonify(count=len(updates))

    @route('/api/plans/<plan_id>/import-cases', ['POST'])
    def import_cases(s,data,plan_id):
        ps.unlocked(s,plan_id)
        destination=ps.require(s,ps.ProjectPlan,plan_id)
        target=ps.require(s,ps.PlanFolder,data['target_folder_id']) if data.get('target_folder_id') else None
        if target and target.plan_id!=plan_id: raise ps.StateError('Destination belongs to another Plan')
        kind=data.get('kind'); source_type=data.get('source_type'); identity=data.get('id')
        picked = kind == 'picked'
        if kind not in ('case','folder','selection','picked','root') or source_type not in ('repository','plan'):
            raise ps.StateError('Choose a case or folder source')
        folder_ids=data.get('folder_ids',[])
        if kind in ('selection','picked') and (not isinstance(folder_ids,list) or any(not isinstance(value,str) or not value for value in folder_ids)):
            raise ps.StateError('Choose valid folder IDs')
        case_ids=data.get('case_ids')
        if case_ids is not None:
            if kind not in ('case','selection','picked') or not isinstance(case_ids,list) or (not case_ids and not (kind in ('selection','picked') and folder_ids)) or any(not isinstance(value,str) or not value for value in case_ids) or len(case_ids)!=len(set(case_ids)):
                raise ps.StateError('Choose unique Test Case IDs for batch import')
        else:
            case_ids=[identity] if kind=='case' else []
        if kind in ('selection','picked') and not(case_ids or folder_ids):raise ps.StateError('Select folders or Test Cases')
        placement=None
        target_id=target.id if target else None
        if any(key in data for key in ('relative_to','insertion','anchor_kind')):
            anchor_kind=data.get('anchor_kind','case')
            if anchor_kind not in ('case','folder') or data.get('insertion') not in ('before','after'):
                raise ps.StateError('Choose a valid sibling and before/after insertion for the import.')
            anchor=ps.require(s,ps.PlanFolder if anchor_kind=='folder' else TestCase,data.get('relative_to'))
            parent=anchor.parent_id if anchor_kind=='folder' else anchor.folder_id
            if anchor.plan_id!=plan_id or parent!=target_id:
                raise ps.StateError('Choose a sibling in the destination folder.')
            placement=dict(relative_to=data['relative_to'],anchor_kind=anchor_kind,insertion=data['insertion'])
        source_plan=data.get('source_plan_id')
        if source_type=='plan':
            origin_plan = ps.require(s,ps.ProjectPlan,source_plan)
            s.info['plan_import_origin'] = dict(type='plan', id=origin_plan.id, name=origin_plan.name)
            if source_plan==plan_id: raise ps.StateError('Choose another Plan as the source')
        else:
            s.info['plan_import_origin'] = {'type': 'repository'}
        decisions=data.get('decisions') or {}
        if not isinstance(decisions,dict): raise ps.StateError('Invalid conflict decisions')
        incoming=[]
        def plan_folder_path(plan, folder):
            return plan.name+'/'+folder.path if folder else plan.name

        target_path = plan_folder_path(destination, target)
        folder_paths = {}

        def read_item(row, destination_folder_path):
            if source_type=='repository':
                meta=metadata(row.source_text)
                item=dict(id=row.id,name=row.name,note='',source=row.source_text,version=row.modified_at,
                          settings={k:v['default'] for k,v in meta.get('parameters',{}).items()},repository_id=row.id)
                item['source_path'] = repository_source_path(s, row)
            else:
                if row.plan_id!=source_plan: raise ps.StateError('Case belongs to another source Plan')
                if row.script_kind!='single': raise ps.StateError('Only single-file Test Cases can be imported')
                definition_data=definition(runtime['MAIN_PROGRAM_DIR'],row);meta=definition_data['metadata']
                item=dict(id=row.system_id,name=row.display_name,note=row.case_note,source=script_file(runtime['MAIN_PROGRAM_DIR'],row).read_bytes().decode('utf-8'),version=row.modified_at,
                          settings=validate_settings(meta,definition_data['settings']),repository_id=row.repository_id)
                item['source_path'] = plan_folder_path(origin_plan, row.folder_obj)+'/'+row.configured_name
            item['destination_folder_path'] = destination_folder_path
            item.update(source_dates(meta))
            item['canonical']=meta['name'].strip().casefold();incoming.append(item);return item
        def read_folder(identity, parent_path, top=False):
            if source_type=='repository':
                folder=ps.require(s,RepositoryFolder,identity)
                children=[n.folder_id for n in rt.siblings(s,identity)]
                rows=s.query(RepositoryCase).join(RepositoryFolderCase,RepositoryFolderCase.repository_id==RepositoryCase.id).filter(RepositoryFolderCase.folder_id==identity).order_by(RepositoryCase.modified_at.desc(),RepositoryCase.id).all()
            else:
                folder=ps.require(s,ps.PlanFolder,identity)
                if folder.plan_id!=source_plan: raise ps.StateError('Folder belongs to another source Plan')
                children=[f.id for f in ps.siblings(s,source_plan,identity)]
                rows=s.query(TestCase).filter_by(plan_id=source_plan,folder_id=identity,script_kind='single').order_by(TestCase.position,TestCase.system_id).all()
            merge_target = bool(top and kind!='root' and not placement and target and target.normalized_name==folder.name.casefold())
            path = parent_path if merge_target else parent_path+'/'+folder.name
            path = folder_paths.setdefault(path.casefold(), path)
            return dict(id=identity,name=folder.name,merge_target=merge_target,items=[read_item(row,path) for row in rows],
                        children=[read_folder(child,path) for child in children])
        source_scope=source_plan if source_type=='plan' else None
        selection={}
        selection_parents={}
        covered=set()
        if kind=='root':
            root=None if source_type=='plan' else rt.ROOT
            if source_type=='repository':
                rt.ensure(s)
            for key in import_child_orders(s,source_scope,[root]).get(root,()):
                if key.startswith('folder:'):
                    selection[key]=key[7:]
                else:
                    row=ps.require(s,TestCase if source_type=='plan' else RepositoryCase,key)
                    if source_type=='repository' or row.script_kind=='single':
                        selection[key]=row
        if kind=='folder':
            if not isinstance(identity,str) or not identity:raise ps.StateError('Choose a source folder.')
            selection['folder:'+identity]=identity
        if kind in ('selection','picked'):
            source_folders=[ps.require(s,RepositoryFolder if source_type=='repository' else ps.PlanFolder,value) for value in dict.fromkeys(folder_ids)]
            if source_type=='plan' and any(folder.plan_id!=source_plan for folder in source_folders):
                raise ps.StateError('Folder belongs to another source Plan')
            if source_type=='repository' and any(folder.id==rt.ROOT for folder in source_folders):
                raise ps.StateError('The BMC root cannot be selected for batch import')
            if not picked:
                for folder in source_folders:
                    covered.update(rt.subtree(s,folder.id) if source_type=='repository' else [folder.id]+[child.id for child in ps.folder_descendants(s,folder)])
            roots=[folder for folder in source_folders if (ps.require(s,rt.Node,folder.id).parent_id if source_type=='repository' else folder.parent_id) not in covered]
            for folder in roots:
                selection['folder:'+folder.id]=folder.id
                selection_parents['folder:'+folder.id]=(ps.require(s,rt.Node,folder.id) if source_type=='repository' else folder).parent_id
        for case_id in case_ids:
            row=ps.require(s,RepositoryCase if source_type=='repository' else TestCase,case_id)
            if source_type=='plan' and row.plan_id!=source_plan:raise ps.StateError('Case belongs to another source Plan')
            member=s.get(RepositoryFolderCase,case_id) if source_type=='repository' else row
            if member is None:
                rt.ensure(s)
                member=ps.require(s,RepositoryFolderCase,case_id)
            if member.folder_id not in covered:
                selection[case_id]=row
                selection_parents[case_id]=member.folder_id
        keys=ordered_import_selection(s,source_scope,selection_parents) if selection_parents and len(selection)>1 else selection
        if any(key.startswith('folder:') for key in selection):
            for folder in s.query(ps.PlanFolder).filter_by(plan_id=plan_id):
                path = plan_folder_path(destination, folder)
                folder_paths[path.casefold()] = path
        if picked:
            root = None if source_type == 'plan' else rt.ROOT
            parents = {root}
            for parent in selection_parents.values():
                while parent not in parents:
                    parents.add(parent)
                    parent = ps.require(s, ps.PlanFolder if source_type == 'plan' else rt.Node, parent).parent_id
            children = import_child_orders(s, source_scope, list(parents))
            folder_names = {f.id: f.name for f in source_folders}

            def picked_items(parent, path):
                # Walk in source order, retaining only explicitly checked folders as containers.
                result = {}
                for key in children.get(parent, ()):
                    if key.startswith('folder:'):
                        fid = key[7:]
                        if fid in folder_names:
                            name = folder_names[fid]
                            child_path = folder_paths.get((path + '/' + name).casefold(), path + '/' + name)
                            result[key] = dict(name=name, entries=picked_items(fid, child_path))
                        elif fid in parents:
                            result.update(picked_items(fid, path))
                    elif key in selection:
                        result[key] = read_item(selection[key], path)
                return result

            items = picked_items(root, target_path)
        else:
            items={key:read_folder(selection[key],target_path,top=True) if key.startswith('folder:') else read_item(selection[key],target_path) for key in keys}
        def fingerprint(source,settings,version,note,path):
            return hashlib.sha256(json.dumps([source,settings,version,note,destination.name,path],sort_keys=True).encode()).hexdigest()
        existing=[];actual={}
        for tc in s.query(TestCase).filter_by(plan_id=plan_id).order_by(TestCase.system_id):
            try: source=script_file(runtime['MAIN_PROGRAM_DIR'],tc).read_text(encoding='utf-8');canonical=metadata(source)['name'].strip().casefold()
            except (OSError,UnicodeError,SyntaxError,ps.StateError): source='';canonical=tc.normalized_name
            folder_path = plan_folder_path(destination, tc.folder_obj)
            path = folder_path+'/'+tc.configured_name
            existing.append(dict(id=tc.system_id,name=tc.display_name,note=tc.case_note,canonical=canonical,modified_at=tc.modified_at,**source_dates_for_case(runtime['MAIN_PROGRAM_DIR'],tc),
                                 folder_path=folder_path,path=path,token=fingerprint(source,json.loads(tc.settings_json or '{}'),tc.modified_at,tc.case_note,path)))
            actual[tc.system_id]=tc
        conflicts=[]
        for item in incoming:
            matches=[x for x in existing if x['note'].casefold()==item['note'].casefold() and (x['canonical']==item['canonical'] or x['name'].casefold()==item['name'].casefold())]
            same=[x for x in matches if x['modified_at']==item['version']]
            candidates=same or matches;decision=decisions.get(item['id'],{})
            item['action']='new'
            if candidates:
                valid_target=next((x for x in candidates if x['id']==decision.get('target_id') and x['token']==decision.get('target_token')),None)
                valid=valid_target and decision.get('action') in (('overwrite','skip') if same else ('overwrite','coexist','skip'))
                if not valid:
                    conflicts.append(dict(id=item['id'],name=(item['name']+'_'+item['note'] if item['note'] else item['name']),modified_at=item['version'],same_version=bool(same),
                                          source_scope=origin_plan.name if source_type=='plan' else 'Repository',source_path=item['source_path'],
                                          target_scope=destination.name,targets=[candidate.copy() for candidate in candidates]));continue
                item['action']=decision['action'];item['target_id']=valid_target['id']
                if item['action']=='skip':continue
            if item['action']=='overwrite':
                descriptor=next(x for x in existing if x['id']==item['target_id'])
            else:
                name=item['name'];item['display_name']=name
                descriptor=dict(id='incoming:'+item['id'],name=name,folder_path=item['destination_folder_path']);existing.append(descriptor)
            name=descriptor['name']+('_'+item['note'] if item['note'] else '')
            path=descriptor['folder_path']+'/'+name
            descriptor.update(note=item['note'],canonical=item['canonical'],modified_at=item['version'],path=path,
                              source_created_at=item['source_created_at'],source_modified_at=item['source_modified_at'],
                              token=fingerprint(item['source'],item['settings'],item['version'],item['note'],path))
        if conflicts:return jsonify(error='Resolve Test Case conflicts before importing.',conflicts=conflicts),409
        paths=[];originals={};added=[];updated=[];skipped=[]
        folder_copies={};new_keys={}
        def apply_item(item,folder):
            if item['action']=='skip':skipped.append(item['name']);return
            previous = None
            if item['action']=='overwrite':
                tc=actual[item['target_id']];path=script_file(runtime['MAIN_PROGRAM_DIR'],tc)
                previous = import_case_values(tc)
                previous_bytes = path.read_bytes()
                previous_source = previous_bytes.decode('utf-8')
                originals.setdefault(path, previous_bytes)
                overwrite_source(s, tc, path, previous_source, item['source'], item['settings'])
                updated.append(tc)
            else:
                row=RepositoryCase(name=item['display_name'],source_text=item['source'],modified_at=item['version'])
                tc=copy_case(s,row,plan_id,folder,paths,item['note']);actual['incoming:'+item['id']]=tc;added.append(tc)
            tc.case_note=item['note'];tc.repository_id=item['repository_id'];tc.modified_at=item['version']
            tc.settings_json=json.dumps(item['settings'],ensure_ascii=False)
            record_case_import(s, tc, item['source_path'], previous)
            return tc
        def apply_folder(node,parent,folder=None):
            parent_id=parent.id if parent else None
            if folder is None:
                folder=next((f for f in ps.siblings(s,plan_id,parent_id) if f.normalized_name==node['name'].casefold()),None)
            if folder is None:
                folder=ps.create_folder(s,plan_id,node['name'],parent_id)
                new_keys['folder:'+node['id']]='folder:'+folder.id
            folder_copies[node['id']]=folder.id
            for item in node['items']:
                tc=apply_item(item,folder)
                if item['action'] in ('new','coexist'):
                    new_keys[item['id']]=tc.system_id
            for child in node['children']:apply_folder(child,folder)
            return folder
        def copy_picked(entries, parent, blocks):
            parent_id = parent.id if parent else None
            block = blocks.setdefault(parent_id, {})
            for key, item in entries.items():
                if key.startswith('folder:'):
                    folder = next((f for f in ps.siblings(s, plan_id, parent_id)
                                   if f.normalized_name == item['name'].casefold()), None)
                    if folder is None:
                        folder = ps.create_folder(s, plan_id, item['name'], parent_id)
                        new_keys[key] = 'folder:' + folder.id
                    folder_copies[key[7:]] = folder.id
                    block['folder:' + folder.id] = None
                    copy_picked(item['entries'], folder, blocks)
                else:
                    tc = apply_item(item, parent)
                    if tc and tc.folder_id == parent_id:
                        block[tc.system_id] = None
        try:
            destination.folders_migrated=True
            placed={}
            if picked:
                blocks = {}
                copy_picked(items, target, blocks)
                current = import_child_orders(s, plan_id, list(blocks))
                for parent_id, block in blocks.items():
                    if block:
                        order = list(block) + [key for key in current.get(parent_id, ()) if key not in block]
                        co.save(s, 'plan:'+plan_id, parent_id, order, tree=True)
            for key,item in (() if picked else items.items()):
                if key.startswith('folder:'):
                    merge_target=target if item['merge_target'] else None
                    apply_folder(item,target,merge_target)
                    if merge_target and len(items)>1:
                        child_keys=import_child_orders(s,source_scope,[item['id']]).get(item['id'],())
                        placed.update((child,new_keys[child]) for child in child_keys if child in new_keys)
                    if key in new_keys:
                        placed[key]=new_keys[key]
                else:
                    tc=apply_item(item,target)
                    if item['action'] in ('new','coexist'):
                        placed[key]=tc.system_id
            if not picked:
                preserve_import_order(s,source_scope,plan_id,folder_copies,new_keys)
            if placed and (placement or len(items)>1):
                placed_keys=list(placed.values())
                folders={'folder:'+f.id:f for f in ps.siblings(s,plan_id,target_id)}
                rows=co.plan_rows(s,plan_id,s.query(TestCase).filter_by(plan_id=plan_id,folder_id=target_id))
                cases={tc.system_id:tc for tc in rows}
                try:
                    order=co.tree_insertion(s,'plan:'+plan_id,target_id,[f.id for f in folders.values()],list(cases),placed_keys,placement)
                except ValueError as error:
                    raise ps.StateError(str(error)) from error
                ps.normalize([cases[key] for key in order if key in cases])
                ps.normalize([folders[key] for key in order if key in folders])
                co.save(s,'plan:'+plan_id,target_id,order,tree=True)
            s.commit()
        except Exception:
            s.rollback()
            for path,original in originals.items():path.write_bytes(original)
            remove_copies(paths);raise
        folders_created=sum('folder:'+identity in new_keys for identity in folder_copies)
        return jsonify(added=[tc.to_dict() for tc in added],updated=[tc.to_dict() for tc in updated],skipped=skipped,
                       direct_folders=sum(key.startswith('folder:') for key in items),
                       direct_cases=sum(item['action']!='skip' for key,item in items.items() if not key.startswith('folder:')),
                       folders_created=folders_created,folders_merged=len(folder_copies)-folders_created),201

    @route('/api/plans/<plan_id>/testcases/<tc_id>/definition', ['GET'])
    def single_definition(s, data, plan_id, tc_id):
        tc = ps.require(s, TestCase, tc_id)
        if tc.plan_id != plan_id or tc.script_kind != 'single':
            raise ps.StateError('Single-file Plan Test Case not found', 404)
        result = definition(runtime['MAIN_PROGRAM_DIR'], tc)
        result['editing_locked'] = bool(s.query(TaskTestCase).filter_by(testcase_id=tc_id, status='Running').first())
        return definition_response(result)

    @route('/api/plans/<plan_id>/testcases/<tc_id>/definition', ['PUT'])
    def single_update(s, data, plan_id, tc_id):
        tc = ps.require(s, TestCase, tc_id)
        if tc.plan_id != plan_id or tc.script_kind != 'single':
            raise ps.StateError('Single-file Plan Test Case not found', 404)
        if s.query(TaskTestCase).filter_by(testcase_id=tc_id, status='Running').first():
            raise ps.StateError('This Test Case is running. Stop or finish execution before editing.', 409)
        if data.get('settings_revision') != (tc.settings_revision or 0):
            raise ps.StateError('The Plan Test Case changed. Reload before saving.', 409)
        path = script_file(runtime['MAIN_PROGRAM_DIR'], tc)
        original_bytes = path.read_bytes()
        original = original_bytes.decode('utf-8').replace('\r\n', '\n').replace('\r', '\n')
        source = data.get('source', original)
        if not isinstance(source, str):
            raise ps.StateError('Python source must be text')
        meta = metadata(source, authoring=source != original)
        original_meta = metadata(original)
        if meta.get('created_at') != original_meta.get('created_at'):
            raise ps.StateError('The original source creation time must be preserved.')
        if source != original:
            source = stamp_source_edit(source)
            meta = metadata(source)
        if meta['automation'] != original_meta['automation']:
            raise ps.StateError('Automation classification belongs to the source method. Import a new Repository version to change it.')
        settings = validate_settings(meta, data.get('settings', json.loads(tc.settings_json or '{}')))
        reasons = []
        if settings != json.loads(tc.settings_json or '{}'):
            reasons.append('Parameter Modified')
        if source != original:
            reasons.append('Case Modified')
        if reasons:
            tc.modified_at = meta.get('modified_at')
            tc.settings_json = json.dumps(settings, ensure_ascii=False)
            tc.settings_revision = (tc.settings_revision or 0) + 1
            for membership in s.query(TaskTestCase).filter_by(testcase_id=tc_id):
                if membership.executed_at or membership.result_json or membership.manual_override_json or membership.status in ('Passed', 'Failed', 'CP', 'C-PASS'):
                    membership.mark_for_retest(*reasons)
            try:
                if source != original:
                    path.write_bytes(source.encode('utf-8'))
                s.commit()
            except Exception:
                if source != original:
                    path.write_bytes(original_bytes)
                raise
        return definition_response(definition(runtime['MAIN_PROGRAM_DIR'], tc))
