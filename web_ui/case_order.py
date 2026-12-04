"""Shared folder-local ordering for Repository, Plan and Task views.

Only manual moves store an override. New cases follow the saved selection in
natural order; stale IDs are ignored. Resorting returns a folder to automatic
number ordering without touching definitions or execution evidence.
"""
import json
import re
from collections import defaultdict
from models import CaseListOrder


def natural_key(name):
    return tuple((1, int(part)) if part.isdigit() else (0, part.casefold())
                 for part in re.split(r'(\d+)', name or ''))


def arrange(session, scope, records):
    groups = {}
    for record in records:
        groups.setdefault(record.get('folder_id') or '', []).append(record)
    orders = {row.folder: json.loads(row.case_ids)
              for row in session.query(CaseListOrder).filter_by(scope=scope)}
    result = []
    for folder, rows in groups.items():
        rank = {identity: n for n, identity in enumerate(orders.get(folder, []))}
        rows.sort(key=lambda r: (rank.get(r['id'], len(rank)),
                                natural_key(r.get('tc_name', r.get('name', ''))),
                                r.get('modified_at') or '', r['id']))
        result.extend(rows)
    return result


def tree_orders(session, scope):
    """Older case-only overrides retain the folders-first presentation."""
    result = {}
    for row in session.query(CaseListOrder).filter_by(scope=scope):
        keys = json.loads(row.case_ids)
        if any(key.startswith('folder:') for key in keys):
            result[row.folder] = keys
    return result


def ordered_children(session, scope, folders, cases, orders):
    """Group the visible sibling order by parent, including folders and Cases."""
    children = defaultdict(list)
    for parent, identity in folders:
        children[parent].append(('Folder', identity))
    for case in arrange(session, scope, cases):
        children[case['folder_id']].append(('Test Case', case['id']))
    for parent, keys in children.items():
        rank = {key: n for n, key in enumerate(orders.get(parent or '', []))}
        keys.sort(key=lambda k: rank.get('folder:'+k[1] if k[0]=='Folder' else k[1], len(rank)))
    return children


def tree_positions(session, scope, folders, cases, orders, *, start):
    for keys in ordered_children(session, scope, folders, cases, orders).values():
        for position, key in enumerate(keys, start):
            yield key, position


def tree_insertion(session, scope, folder, folder_ids, case_ids, moving, data):
    """Insert against a sibling, or append a block when there is no edge anchor."""
    row = session.get(CaseListOrder, (scope, folder or ''))
    keys = ['folder:'+i for i in folder_ids] + case_ids
    if row:
        saved = json.loads(row.case_ids)
        if any(i.startswith('folder:') for i in saved):
            rank = {key: index for index, key in enumerate(saved)}
            keys.sort(key=lambda key: rank.get(key, len(rank)))
    selected = set(moving)
    keys = [key for key in keys if key not in selected]
    if data is None:
        return keys + moving
    identity = data.get('relative_to')
    kind = data['anchor_kind']
    if not isinstance(identity, str) or kind not in ('folder', 'case'):
        raise ValueError('Choose a folder or Test Case as the insertion target.')
    anchor = 'folder:'+identity if kind == 'folder' else identity
    if anchor not in keys or data.get('insertion') not in ('before', 'after'):
        raise ValueError('Choose another sibling in the destination folder.')
    order = data.get('item_order', moving)
    if not isinstance(order, list) or not all(isinstance(i,str) for i in order):
        raise ValueError('Invalid selection order.')
    block = list(dict.fromkeys(i for i in order if i in selected))
    if set(block) != selected:
        raise ValueError('Selection order is incomplete.')
    index = keys.index(anchor) + (data['insertion'] == 'after')
    keys[index:index] = block
    return keys


def save(session, scope, folder, ids, *, tree=False):
    key = (scope, folder or '')
    row = session.get(CaseListOrder, key)
    if row is None:
        row = CaseListOrder(scope=scope, folder=folder or '')
        session.add(row)
    elif not tree:
        # Case-only callers reorder the case slots without erasing folder slots.
        previous = json.loads(row.case_ids)
        if any(i.startswith('folder:') for i in previous):
            pending = iter(ids)
            current = set(ids)
            slots = [i if i.startswith('folder:') else next(pending)
                     for i in previous if i.startswith('folder:') or i in current]
            ids = slots + list(pending)
    row.case_ids = json.dumps(ids)


def reset(session, scope, folder):
    row = session.get(CaseListOrder, (scope, folder or ''))
    if row is not None:
        session.delete(row)
        session.flush()


def forget(session, scope, folder, ids):
    row = session.get(CaseListOrder, (scope, folder or ''))
    if row:
        row.case_ids = json.dumps([i for i in json.loads(row.case_ids) if i not in ids])


def plan_rows(session, plan_id, rows):
    rows = list(rows)
    by_id = {row.system_id: row for row in rows}
    return [by_id[r['id']] for r in arrange(session, 'plan:'+plan_id,
            [dict(id=r.system_id, tc_name=r.configured_name, folder_id=r.folder_id,
                  modified_at=r.modified_at) for r in rows])]
