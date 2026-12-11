"""Record one Plan operation in the same transaction as its changes."""
import json
from datetime import datetime, timezone

from flask import request
from sqlalchemy import and_, event, func

import case_order
from models import CaseHistoryEntry, PlanFolder, PlanHistory, PlanSKU, ProjectPlan, TestCase


OPERATIONS = {
    'patch_plan': 'Update Plan', 'current_folders': 'Create folder',
    'current_folder': 'Update folder', 'current_folder_reorder': 'Reorder folders',
    'current_testcase_delete': 'Delete Test Case', 'patch_testcase': 'Update Test Case',
    'current_delete_selection': 'Delete items', 'remove_with_folder_policy': 'Delete items',
    'current_move_selection': 'Move items', 'move_plan_testcases': 'Move Test Cases',
    'reorder_plan_testcases': 'Reorder Test Cases', 'current_case_resort': 'Sort Test Cases',
    'repository_add_to_plan': 'Import Test Cases',
    'repository_folder_add_to_plan': 'Import Test Cases', 'import_cases': 'Import Test Cases',
    'import_tc': 'Import Test Cases', 'delete_tc': 'Delete Test Cases',
    'case_configuration': 'Configure Test Case', 'single_update': 'Update parameters', 'update_from_repository': 'Update Test Case',
    'batch_update_from_repository': 'Update Test Case',
}

LEGACY_OPERATION_LABELS = {
    'Remove Test Case': 'Delete Test Case',
    'Remove Test Cases': 'Delete Test Cases',
    'Remove items': 'Delete items',
}


def operation_targets(args, data):
    """Return items operated on, excluding drop anchors and destination folders."""
    targets = {args.get(key) for key in ('folder_id', 'tc_id', 'repository_id', 'testcase_id')}
    for key in ('case_ids', 'testcase_ids', 'folder_ids', 'ids'):
        values = data.get(key)
        if isinstance(values, list):
            targets.update(i for i in values if isinstance(i, str))
    targets.discard(None)
    return targets


def snapshot(session, plan_id, *, plan_only=False):
    items = {}
    name = session.query(ProjectPlan.name).filter_by(id=plan_id).scalar()
    if name is None:
        return items
    items['Plan', plan_id] = {'name': name}
    sku = session.get(PlanSKU, plan_id)
    if sku:
        items['Plan', plan_id]['SKU'] = sku.sku_id
    if plan_only:
        return items
    folders = {f.id: f for f in session.query(PlanFolder.id, PlanFolder.parent_id,
               PlanFolder.name, PlanFolder.position).filter_by(plan_id=plan_id)}
    paths = {None: name}

    def path(identity):
        if identity not in paths:
            folder = folders[identity]
            paths[identity] = path(folder.parent_id) + '/' + folder.name
        return paths[identity]

    for folder in folders.values():
        items['Folder', folder.id] = dict(path=path(folder.id), position=folder.position + 1)
    cases = session.query(TestCase.system_id, TestCase.display_name, TestCase.folder_id,
                          TestCase.modified_at, TestCase.case_note, TestCase.settings_json,
                          CaseHistoryEntry.repository_id).outerjoin(CaseHistoryEntry, and_(
                              TestCase.script_kind == 'single',
                              CaseHistoryEntry.repository_id == TestCase.repository_id,
                              CaseHistoryEntry.modified_at == func.coalesce(TestCase.modified_at, '')
                          )).filter(TestCase.plan_id == plan_id)
    records = []
    for case in cases:
        label = case.display_name + ('_' + case.case_note if case.case_note else '')
        items['Test Case', case.system_id] = dict(name=label, folder=path(case.folder_id),
            version=case.modified_at, parameters=json.loads(case.settings_json or '{}'))
        if case.repository_id:
            items['Test Case', case.system_id]['case_history'] = dict(
                repository_id=case.repository_id, through=case.modified_at or '')
        if case.case_note:
            items['Test Case', case.system_id]['case_note'] = case.case_note
        records.append(dict(id=case.system_id, name=label, folder_id=case.folder_id,
                            modified_at=case.modified_at))
    scope = 'plan:'+plan_id
    siblings = sorted(folders.values(), key=lambda f: (f.position, f.id))
    orders = case_order.tree_orders(session, scope)
    for key, position in case_order.tree_positions(session, scope,
            ((f.parent_id, f.id) for f in siblings), records, orders, start=1):
        items[key]['position'] = position
    return items


def differences(before, after, overwrites, targets=()):
    changes = []
    for key in sorted(before.keys() | after.keys()):
        old, new = before.get(key, {}), after.get(key, {})
        overwritten = key[0] == 'Test Case' and key[1] in overwrites
        if old == new and not overwritten:
            continue
        item = new or old
        change = dict(kind=key[0], item=item.get('name') or item['path'])
        if key[1] in targets:
            change['direct'] = True
        if 'case_history' in item:
            change['case_history'] = item['case_history']
        fields = [k for k in dict.fromkeys([*old, *new])
                  if k not in ('parameters', 'case_history') and old.get(k) != new.get(k)]
        if 'folder' in fields and 'position' in old and 'position' in new and 'position' not in fields:
            fields.append('position')
        previous = {k: old[k] for k in fields if k in old}
        current = {k: new[k] for k in fields if k in new}
        if old and new and old.get('parameters') != new.get('parameters'):
            a, b = old['parameters'], new['parameters']
            names = sorted(k for k in a.keys() | b.keys() if k not in a or k not in b or a[k] != b[k])
            previous['parameters'] = {k: a[k] for k in names if k in a}
            current['parameters'] = {k: b[k] for k in names if k in b}
        if previous or current:
            changes.append(dict(change, before=previous, after=current))
        if overwritten:
            if overwrites[key[1]]:
                changes.append(dict(change, before={'source': 'Previous Python source'},
                                    after={'source': 'Replaced during import'}))
            elif not previous and not current:
                changes.append(dict(change, before={}, after={'action': 'Overwrite'}))
    return changes


def action_item(kind, identity, old, new, *, moving=False, overwrite=False):
    old, new = old or {}, new or {}
    item = new or old
    result = dict(kind=kind, item=item.get('name') or item.get('path') or item.get('folder_path'),
                  identity=identity)
    if 'case_history' in item:
        result['case_history'] = item['case_history']
    fields = [k for k in dict.fromkeys([*old, *new]) if k != 'case_history' and old.get(k) != new.get(k)]
    if old and new and (moving or fields and set(fields) <= {'position','folder'}):
        def location(record):
            return dict(path=record.get('folder') or record.get('path') or record.get('folder_path'),
                        position=record.get('position'))
        result['move'] = dict(source=location(old), destination=location(new))
    else:
        result['before'] = {k:old[k] for k in fields if k in old}
        result['after'] = {k:new[k] for k in fields if k in new}
        if overwrite:
            result['after']['action'] = 'Overwrite'
    return result


def import_case_values(tc):
    values = dict(name=tc.configured_name, version=tc.modified_at, parameters=json.loads(tc.settings_json or '{}'))
    if tc.case_note:
        values['case_note'] = tc.case_note
    return values


def record_case_import(session, tc, source_path, previous=None):
    values = import_case_values(tc)
    if tc.repository_id and session.get(CaseHistoryEntry, (tc.repository_id, tc.modified_at or '')):
        values['case_history'] = dict(repository_id=tc.repository_id, through=tc.modified_at or '')
    item = action_item('Test Case', tc.system_id, previous, values, overwrite=previous is not None)
    item['import_case'] = dict(action='add' if previous is None else 'overwrite', source_path=source_path)
    session.info.setdefault('plan_import_items', []).append(item)


def watch(session, plan_id, operation):
    # Some handlers commit internally to coordinate their filesystem changes.
    # Attach to that first commit, before the database transaction is finalized.
    watched = session.info.setdefault('history_plans', set())
    if plan_id in watched:
        return
    watched.add(plan_id)
    data = request.get_json(silent=True) or {}
    folder_move = operation == 'Update folder' and ('relative_to' in data or 'parent_id' in data) and 'name' not in data
    # Renaming a Plan changes its display root without moving its contents.
    plan_only = request.endpoint == 'patch_plan'
    before = snapshot(session, plan_id, plan_only=plan_only)
    operator = request.environ.get('REMOTE_USER')
    targets = operation_targets(request.view_args or {}, data)
    batch_update = request.endpoint == 'batch_update_from_repository'

    def add_entry(transaction, changes, at):
        transaction.add(PlanHistory(plan_id=plan_id, recorded_at=at, operator=operator,
            operation=operation, changes=json.dumps(changes, ensure_ascii=False)))

    @event.listens_for(session, 'before_commit', once=True)
    def record(transaction):
        transaction.flush()
        after = snapshot(transaction, plan_id, plan_only=plan_only)
        overwrites = transaction.info.get('plan_import_overwrites', {})
        at = datetime.now(timezone.utc).isoformat()
        if batch_update:
            # Each selected Plan copy owns its audit entry, even when several
            # copies with distinct notes adopt the same Repository revision.
            for update in data['items']:
                identity = update['id']
                key = ('Test Case', identity)
                old, new = before[key], after[key]
                changes = differences({key: old}, {key: new}, overwrites, (identity,))
                changes[0]['changed_items'] = [action_item('Test Case', identity, old, new, overwrite=identity in overwrites)]
                changes[0]['import_origin'] = {'type': 'repository'}
                add_entry(transaction, changes, at)
            return
        changes = differences(before, after, overwrites, targets)
        if changes:
            if operation == 'Sort Test Cases':
                key = ('Folder', data.get('folder_id'))
                changes[0]['action_items'] = [dict(item=after.get(key, {}).get('path', after['Plan', plan_id]['name']), kind='Folder')]
            else:
                imports = transaction.info.get('plan_import_items', [])
                imported_keys = set()
                for item in imports:
                    key = ('Test Case', item['identity'])
                    imported_keys.add(key)
                    dest = after[key]
                    receipt = item['import_case']
                    receipt.update(destination_plan=after['Plan', plan_id]['name'],
                                   destination_path=dest['folder']+'/'+item['item'])
                    if receipt['action'] == 'add':
                        item['after']['position'] = dest['position']
                        item['after']['folder'] = dest['folder']
                keys = [key for key in sorted(before.keys() | after.keys())
                        if key not in imported_keys and (before.get(key) != after.get(key) or key[1] in overwrites)]
                changes[0]['changed_items'] = imports + [action_item(key[0], key[1], before.get(key), after.get(key),
                    moving=folder_move or operation.startswith(('Move','Reorder')), overwrite=key[1] in overwrites)
                    for key in keys]
            reason=session.info.get('plan_deletion_reason')
            if reason:
                changes[0]['deletion_reason']=reason
            origin = session.info.get('plan_import_origin')
            if origin:
                changes[0]['import_origin'] = origin
            add_entry(transaction, changes, at)


def entries(session, plan_id):
    rows = session.query(PlanHistory).filter_by(plan_id=plan_id).order_by(PlanHistory.id.desc())
    result, batches = [], {}
    for row in rows:
        key = (row.batch_id, row.operator)
        changes = json.loads(row.changes)
        items = changes[0].pop('action_items', None) if changes else None
        changed = changes[0].pop('changed_items', None) if changes else None
        origin = changes[0].pop('import_origin', None) if changes else None
        reason = changes[0].pop('deletion_reason', None) if changes else None
        key = (*key, json.dumps(origin, sort_keys=True), reason, items is not None, changed is not None)
        if row.batch_id and key in batches:
            batches[key]['changes'].extend(changes)
            if items is not None:
                batches[key]['action_items'].extend(items)
            if changed is not None:
                batches[key]['changed_items'].extend(changed)
            continue
        operation = LEGACY_OPERATION_LABELS.get(row.operation, row.operation)
        entry = dict(time=row.recorded_at, operator=row.operator, operation=operation, changes=changes)
        if items is not None:
            entry['action_items'] = items
        if changed is not None:
            entry['changed_items'] = changed
        if reason:
            entry['deletion_reason'] = reason
        if origin:
            entry['import_origin'] = origin
        result.append(entry)
        if row.batch_id:
            batches[key] = entry
    return result
