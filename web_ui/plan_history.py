"""Record one Plan operation in the same transaction as its changes."""
import json
from collections import Counter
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
}

LEGACY_OPERATION_LABELS = {
    'Remove Test Case': 'Delete Test Case',
    'Remove Test Cases': 'Delete Test Cases',
    'Remove items': 'Delete items',
}


def snapshot(session, plan_id, order):
    items = {}
    name = session.query(ProjectPlan.name).filter_by(id=plan_id).scalar()
    if name is None:
        return items
    items['Plan', plan_id] = {'name': name}
    sku = session.get(PlanSKU, plan_id)
    if sku:
        items['Plan', plan_id]['SKU'] = sku.sku_id
    folders = {f.id: f for f in session.query(PlanFolder.id, PlanFolder.parent_id,
               PlanFolder.name, PlanFolder.position).filter_by(plan_id=plan_id)}
    paths = {None: 'BMC'}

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
        if order:
            records.append(dict(id=case.system_id, name=label, folder_id=case.folder_id,
                                modified_at=case.modified_at))
    positions = Counter()
    ordered = case_order.arrange(session, 'plan:'+plan_id, records) if records else ()
    for case in ordered:
        positions[case['folder_id']] += 1
        items['Test Case', case['id']]['position'] = positions[case['folder_id']]
    return items


def differences(before, after, overwrites):
    changes = []
    for key in sorted(before.keys() | after.keys()):
        old, new = before.get(key, {}), after.get(key, {})
        overwritten = key[0] == 'Test Case' and key[1] in overwrites
        if old == new and not overwritten:
            continue
        item = new or old
        change = dict(kind=key[0], item=item.get('name') or item['path'])
        if 'case_history' in item:
            change['case_history'] = item['case_history']
        fields = [k for k in dict.fromkeys([*old, *new])
                  if k not in ('parameters', 'case_history') and old.get(k) != new.get(k)]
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


def watch(session, plan_id, operation):
    # Some handlers commit internally to coordinate their filesystem changes.
    # Attach to that first commit, before the database transaction is finalized.
    watched = session.info.setdefault('history_plans', set())
    if plan_id in watched:
        return
    watched.add(plan_id)
    order = operation in ('Move items', 'Move Test Cases', 'Reorder Test Cases', 'Sort Test Cases')
    before = snapshot(session, plan_id, order)
    operator = request.environ.get('REMOTE_USER')
    @event.listens_for(session, 'before_commit', once=True)
    def record(transaction):
        transaction.flush()
        changes = differences(before, snapshot(transaction, plan_id, order),
                              transaction.info.get('plan_import_overwrites', {}))
        if changes:
            reason=session.info.get('plan_deletion_reason')
            if reason:
                changes[0]['deletion_reason']=reason
            origin = session.info.get('plan_import_origin')
            if origin:
                changes[0]['import_origin'] = origin
            transaction.add(PlanHistory(plan_id=plan_id, recorded_at=datetime.now(timezone.utc).isoformat(),
                operator=operator, operation=operation, changes=json.dumps(changes, ensure_ascii=False)))


def entries(session, plan_id):
    rows = session.query(PlanHistory).filter_by(plan_id=plan_id).order_by(PlanHistory.id.desc())
    result, batches = [], {}
    for row in rows:
        key = (row.batch_id, row.operator)
        changes = json.loads(row.changes)
        origin = changes[0].pop('import_origin', None) if changes else None
        reason = changes[0].pop('deletion_reason', None) if changes else None
        key = (*key, json.dumps(origin, sort_keys=True), reason)
        if row.batch_id and key in batches:
            batches[key]['changes'].extend(changes)
            continue
        operation = LEGACY_OPERATION_LABELS.get(row.operation, row.operation)
        entry = dict(time=row.recorded_at, operator=row.operator, operation=operation, changes=changes)
        if reason:
            entry['deletion_reason'] = reason
        if origin:
            entry['import_origin'] = origin
        result.append(entry)
        if row.batch_id:
            batches[key] = entry
    return result
