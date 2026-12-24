"""Transactional Plan structure and live Task state.

Every write starts with SQLite BEGIN IMMEDIATE before reading lock state. A Plan
is locked by a Task row, so independent processes observe the same lock.
"""
from result_policy import validate_case_cp
from case_log import test_log_text, result_note
import json
import case_order as co
import plan_history
import task_environment as te
import shutil
import time
import uuid
from collections import defaultdict
from itertools import groupby
from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.orm import Session, defer
from models import Base, PlanFolder, ProjectPlan, TestCase, Task, TaskTestCase, Category, PlanSubfolder, RepositoryCase, CaseListOrder

class StateError(ValueError):
    def __init__(self, message, code=400):
        super().__init__(message); self.code = code

def normalized_plan_name(value):
    return '_'.join(value.split())


def validate_plan_name(session, project_id, name, exclude_id=None):
    if not isinstance(name, str) or not (name := normalized_plan_name(name)):
        raise StateError('Enter a name.')
    plans = session.query(ProjectPlan.id, ProjectPlan.name).filter_by(project_id=project_id)
    if any(pid != exclude_id and normalized_plan_name(existing) == name for pid, existing in plans):
        raise StateError('A Plan with this name already exists.', 409)
    return name


def migrate_plan_names(session):
    """Change only unambiguous names; keep IDs and historical records intact."""
    grouped = defaultdict(list)
    for plan in session.query(ProjectPlan):
        grouped[plan.project_id, normalized_plan_name(plan.name)].append(plan)
    for (_, name), plans in grouped.items():
        if len(plans) == 1 and name and plans[0].name != name:
            plans[0].name = name
        elif any(plan.name != name for plan in plans):
            import logging
            logging.warning('Plan names require manual resolution for IDs %s', [p.id for p in plans])


def begin_write(session):
    if not session.in_transaction():
        session.execute(text('BEGIN IMMEDIATE'))

def require(session, model, identity):
    if not identity: raise StateError(f"Missing {model.__name__} identity",400)
    row=session.get(model, identity)
    if row is None: raise StateError(f'{model.__name__} not found',404)
    if model is Task and json.loads(row.task_metadata or '{}').get('task_status') == 'Deleted':
        raise StateError('This Task is Deleted.', 409)
    return row

def unlocked(session, plan_id):
    require(session, ProjectPlan, plan_id)
    if session.query(Task).filter_by(plan_id=plan_id,execution_active=True).first():
        raise StateError('Plan is locked by execution',409)

def siblings(session,plan_id,parent_id):
    return session.query(PlanFolder).filter_by(plan_id=plan_id,parent_id=parent_id).order_by(PlanFolder.position,PlanFolder.id).all()

def normalize(rows):
    for position,row in enumerate(rows): row.position=position

def validate_folder(session,plan_id,name,parent_id,identity=None):
    name=(name or '').strip()
    if not name or '/' in name or '\\' in name: raise StateError('Folder name must be nonempty and cannot contain a path separator')
    if parent_id:
        parent=require(session,PlanFolder,parent_id)
        if parent.plan_id != plan_id: raise StateError('Folder belongs to another Plan')
        cursor=parent
        while cursor:
            if cursor.id==identity:raise StateError('A folder cannot become its own descendant')
            cursor=cursor.parent
    if any(f.id!=identity and f.normalized_name==name.casefold() for f in siblings(session,plan_id,parent_id)):
        raise StateError('A sibling folder already has this name',409)
    return name

def create_folder(session,plan_id,name,parent_id=None):
    unlocked(session,plan_id)
    name=validate_folder(session,plan_id,name,parent_id)
    f=PlanFolder(id=str(uuid.uuid4()),plan_id=plan_id,parent_id=parent_id,name=name,normalized_name=name.casefold(),position=len(siblings(session,plan_id,parent_id)))
    require(session,ProjectPlan,plan_id).folders_migrated=True
    session.add(f); session.flush(); return f

def change_folder(session,folder_id,data):
    f=require(session,PlanFolder,folder_id); unlocked(session,f.plan_id)
    old_parent=f.parent_id; parent=data.get('parent_id',old_parent)
    name=validate_folder(session,f.plan_id,data.get('name',f.name),parent,f.id)
    relative=None
    if 'relative_to' in data or 'insertion' in data:
        if not isinstance(data.get('relative_to'),str) or data.get('insertion') not in ('before','after'):
            raise StateError('Supply a relative folder and before/after insertion')
        relative=require(session,PlanFolder,data['relative_to'])
        if relative.id==f.id or relative.plan_id!=f.plan_id or relative.parent_id!=parent:
            raise StateError('Relative folder must be another sibling in the destination Plan and parent')
    destination=[row for row in siblings(session,f.plan_id,parent) if row.id!=f.id]
    f.name=name; f.normalized_name=name.casefold()
    if parent!=old_parent:
        co.forget(session,'plan:'+f.plan_id,old_parent,['folder:'+f.id])
        f.position=len(destination); f.parent_id=parent
        session.flush(); normalize(siblings(session,f.plan_id,old_parent))
        session.expire(f,['parent'])
    if relative:
        position=next(i for i,row in enumerate(destination) if row.id==relative.id)
        destination.insert(position+(data['insertion']=='after'),f)
        normalize(destination)
    session.flush(); return f

def resolve_folder(session,plan_id,data,default='Custom'):
    if data.get('folder_id'):
        f=require(session,PlanFolder,data['folder_id'])
        if f.plan_id!=plan_id: raise StateError('Destination belongs to another Plan')
        return f
    path=data.get('folder_path',data.get('FOLDER_PATH'))
    if path is None:
        path=data.get('category',data.get('CATEGORY')) or default
        if data.get('custom_subfolder'): path='Custom/'+data['custom_subfolder']
    parts=path if isinstance(path,list) else str(path).split('/')
    parts=[str(p).strip() for p in parts]
    if not parts or any(not p for p in parts): parts=['Custom']
    parent=None
    for name in parts:
        match=next((f for f in siblings(session,plan_id,parent) if f.normalized_name==name.casefold()),None)
        if match is None: match=create_folder(session,plan_id,name,parent)
        parent=match.id
    return match

def assign_folder(session,tc,folder):
    if folder is None:
        old=tc.folder_id
        if old is None: return
        tc.folder_id=None; tc.category_id=None; tc.subfolder_id=None
        tc.position=session.query(TestCase).filter(TestCase.plan_id==tc.plan_id,TestCase.folder_id.is_(None),TestCase.system_id!=tc.system_id).count()
        session.flush()
        normalize(session.query(TestCase).filter_by(folder_id=old).order_by(TestCase.position,TestCase.system_id).all())
        session.expire(tc,['folder_obj']); return
    if tc.plan_id!=folder.plan_id: raise StateError('Destination belongs to another Plan')
    old=tc.folder_id
    if old==folder.id: return
    tc.folder_id=folder.id
    tc.position=session.query(TestCase).filter(TestCase.folder_id==folder.id,TestCase.system_id!=tc.system_id).count()
    # Compatibility strings are derived from current placement for old import clients.
    root=folder.parent or folder
    category=session.query(Category).filter_by(name=root.name).first()
    if category is None:
        category=Category(name=root.name); session.add(category); session.flush()
    tc.category_id=category.id; tc.subfolder_id=None
    session.flush()
    if old: normalize(session.query(TestCase).filter_by(folder_id=old).order_by(TestCase.position,TestCase.system_id).all())
    session.expire(tc,['folder_obj'])

def replace_scope(session,task_id,items):
    task=require(session,Task,task_id); unlocked(session,task.plan_id)
    ids=[i['id'] if isinstance(i,dict) else i for i in items]
    if len(ids)!=len(set(ids)): raise StateError('Duplicate Task testcase membership',409)
    for identity in ids:
        tc=require(session,TestCase,identity)
        if tc.plan_id!=task.plan_id: raise StateError('Task scope must belong to its own Plan')
    existing={r.testcase_id:r for r in session.query(TaskTestCase).filter_by(task_id=task_id)}
    for identity,row in existing.items():
        if identity not in ids:
            from execution_safety import live
            if live(session,task.id): raise StateError('Resolve resource locks before removing evidence.',409)
            session.delete(row)
    for position,item in enumerate(items):
        identity=ids[position]; row=existing.get(identity)
        if row is None:
            row=TaskTestCase(task_id=task_id,testcase_id=identity,status='TBD'); session.add(row)
        row.position=position
        if isinstance(item,dict): row.selected=item.get('selected',True)
    session.flush()

def task_case_dict(row,tc,include_evidence=True):
    case=tc.to_dict()
    reasons = row.retest_reasons or ['Reason unavailable'] if row.needs_retest else []
    case.update(status=canonical_status(row.status),selected=bool(row.selected),position=row.position,
                bug_id=row.bug_id or '',executed_at=row.executed_at,note=row.result_note or '',
                manual_override=json.loads(row.manual_override_json) if row.manual_override_json else None,
                duration_ms=row.duration_ms, needs_retest=bool(row.needs_retest),
                retest_reasons=reasons, retest_message='Rerun needed: ' + ', '.join(reasons) if reasons else '')
    if include_evidence:
        case.update(result=json.loads(row.result_json) if row.result_json else None,
                    log_text=test_log_text(row.log_text, row.api_log_text),api_log_text='')
    raw=case['manual_override'].get('modified_at') if case['manual_override'] else row.executed_at
    try:
        case['result_updated_at']=datetime.fromisoformat(raw.replace('Z','+00:00')).astimezone(timezone.utc).isoformat() if raw else None
    except (ValueError,TypeError):
        case['result_updated_at']=None
    return case


def live_task_case(session,task_id,tc_id):
    task=require(session,Task,task_id)
    match=session.query(TaskTestCase,TestCase).join(TestCase,TaskTestCase.testcase_id==TestCase.system_id).filter(
        TaskTestCase.task_id==task_id,TaskTestCase.testcase_id==tc_id,TestCase.plan_id==task.plan_id).first()
    if match is None: raise StateError('Task testcase not found',404)
    return task,match[0],match[1]


def set_manual_status(session,task_id,tc_id,data):
    task,row,tc=live_task_case(session,task_id,tc_id)
    unlocked(session,task.plan_id)
    status=data.get('status'); status='C-PASS' if status=='CP' else status; reason=data.get('reason','')
    if status not in ('TBD','Passed','Failed','Block','CP','C-PASS'): raise StateError('Manual status must be TBD, Passed, Failed, Block, or C-PASS')
    if not isinstance(reason,str): raise StateError('Manual reason must be text')
    if status == 'C-PASS' and not reason.strip(): raise StateError('C-PASS requires a Note in Reason')
    row.status=status
    row.manual_override_json=json.dumps(dict(status=status,reason=reason.strip(),case_note=tc.case_note or '',case_name=tc.configured_name,modified_at=datetime.now(timezone.utc).isoformat()),ensure_ascii=False)
    session.flush()
    return task_case_dict(row,tc)


def summary(session,task_id,root=None,include_evidence=True):
    from task_management import display_setup
    task=require(session,Task,task_id)
    cases=[]; counts={'Passed':0,'Failed':0,'Block':0,'Error':0,'C-PASS':0,'TBD':0}
    query=session.query(TaskTestCase,TestCase).join(TestCase,TaskTestCase.testcase_id==TestCase.system_id).filter(TaskTestCase.task_id==task_id,TestCase.plan_id==task.plan_id).order_by(TaskTestCase.position)
    if not include_evidence:
        query=query.options(defer(TaskTestCase.result_json),defer(TaskTestCase.log_text),defer(TaskTestCase.api_log_text))
    for row,tc in query:
        case=task_case_dict(row,tc,include_evidence=include_evidence)
        import single_case
        meta=single_case.plan_case_metadata(root,tc)
        case['automation']=meta.get('automation','unclassified')
        case.update(single_case.source_dates(meta))
        cases.append(case); counts[canonical_status(row.status) if row.status in ('Passed','Failed','Block','CP','C-PASS','Error') else 'TBD']+=1
    from execution_safety import latest
    lock = latest(session,task_id)
    return dict(safety_state=lock.state if lock else None,
                id=task.id,task_id=task.id,name=task.name,plan_id=task.plan_id,execution_active=bool(task.execution_active),setup=display_setup(task.task_metadata),connection_configured=bool(te.normalize(task.environment_config)["host"]),testcases=co.arrange(session,'plan:'+task.plan_id,cases),counts=counts)

def start_execution(session,task_id,ids):
    task=require(session,Task,task_id)
    if task.execution_active: raise StateError('Task is already executing.',409)
    import execution_safety as safety
    import execution_batch
    if execution_batch.conflicts(session,task) or safety.live(session,task_id):
        raise StateError('Resources retained by another execution.',409)
    if not isinstance(ids,list) or not ids: raise StateError('Select at least one existing Task testcase')
    if len(ids)!=len(set(ids)): raise StateError('Duplicate selection',409)
    rows={r.testcase_id:r for r in session.query(TaskTestCase).filter_by(task_id=task_id)}
    if any(i not in rows for i in ids): raise StateError('Execution cannot add Task scope')
    for i in ids:
        row=rows[i]; row.manual_override_json=None; row.status='TBD'; row.result_json=None; row.result_note=None; row.log_text=None; row.api_log_text=None; row.executed_at=None; row.duration_ms=None
    task.execution_active=True; task.execution_selection=json.dumps(ids); task.execution_token=str(uuid.uuid4())
    task.execution_worker_id=None; task.execution_stop_requested=False
    safety.acquire(session,task)
    return task.execution_token

def canonical_status(status):
    value=str(status or '').casefold()
    return {'pass':'Passed','passed':'Passed','cp':'C-PASS','c-pass':'C-PASS','fail':'Failed','failed':'Failed','error':'Error','nr':'TBD','block':'Block','blocked':'Block','running':'Running','tbd':'TBD','pending':'TBD','tdb':'TBD','interrupted':'TBD'}.get(value,'Failed')

def check_execution_token(task, token):
    if not task.execution_active or not token or token != task.execution_token: raise StateError('Stale or inactive execution',409)

def save_result(session,task_id,data):
    task=require(session,Task,task_id)
    check_execution_token(task,data.get('execution_token'))
    row=session.query(TaskTestCase).filter_by(task_id=task_id,testcase_id=data.get('id') or data.get('testcase_id')).first()
    if row is None: raise StateError('Execution cannot add Task scope',400)
    if not task.execution_active: raise StateError('Task execution is not active',409)
    if row.testcase_id not in json.loads(task.execution_selection or '[]'): raise StateError('Testcase is not selected for this execution')
    row.status=canonical_status(data.get('status'))
    result = dict(data.get('result',data))
    try: validate_case_cp(row.status, result, result_note(result))
    except ValueError as error: raise StateError(str(error))
    row.result_note = result_note(result)
    tc = require(session, TestCase, row.testcase_id)
    result.update(case_note=tc.case_note or '', case_name=tc.configured_name)
    result['note'] = row.result_note
    row.result_json=json.dumps(result,ensure_ascii=False)
    row.log_text=data.get('log_text',data.get('log','')); row.api_log_text=data.get('api_log_text','')
    if result.get('steps') and not result.get('method_results') and 'evidence' in result:
        from case_projection import progress_log
        from models import ExecutionBatch
        batch = session.get(ExecutionBatch,task_id)
        if batch and batch.cursor < len(batch.snapshots):
            methods = batch.snapshots[batch.cursor]['metadata']['test_method']
            row.log_text = progress_log(result,methods,row.log_text)
    row.duration_ms=data.get('duration_ms')
    row.executed_at=data.get('executed_at'); row.bug_id=data.get('bug_id',row.bug_id)
    if row.status in ('Passed','Failed','C-PASS'):
        row.needs_retest=False
        row.retest_reasons=[]
    session.flush()

def request_worker_stop(run):
    run['stop_requested'] = True
    signal = run.get('cancel_event')
    if signal is not None:
        signal.set()
    run['input_queue'].put('__STOP__')


def finish_execution(session,task_id,execution_token):
    task=require(session,Task,task_id)
    check_execution_token(task,execution_token)
    if task.execution_worker_id: raise StateError('Execution worker is still stopping',409)
    from models import ExecutionBatch, ExecutionEvent
    batch=session.get(ExecutionBatch,task_id)
    if batch:
        import execution_batch
        if execution_batch.hold_writes(session, task, batch):
            return
    import execution_safety as safety
    safety.close(session,task)
    for row in session.query(TaskTestCase).filter_by(task_id=task_id,status='Running'):
        row.status='TBD'
        if batch:
            import execution_batch
            history=execution_batch.events(session,batch,row.testcase_id,False)
            summary=execution_batch.stopped_result(batch,execution_batch.events(session,batch,row.testcase_id))
            summary['report_definition']=batch.snapshots[batch.cursor]['metadata']
            if summary.get('steps'):
                from case_projection import progress_log
                row.log_text=progress_log(summary,summary['report_definition']['test_method'],row.log_text)
            row.status=canonical_status(summary.get('status','NR'))
            row.result_json=json.dumps(dict(**summary,reason='Stopped',recovery=history),ensure_ascii=False)
        else:
            row.result_json=None; row.result_note=None; row.log_text=None; row.api_log_text=None; row.executed_at=None; row.duration_ms=None
    if batch:
        session.query(ExecutionEvent).filter_by(task_id=task_id).delete()
        session.delete(batch)
    task.execution_active=False; task.execution_selection=None; task.execution_token=None; task.execution_stop_requested=False

def folder_descendants(session,folder):
    result=[];pending=[folder.id]
    while pending:
        children=session.query(PlanFolder).filter_by(parent_id=pending.pop()).all()
        result.extend(children);pending.extend(f.id for f in children)
    return result

def impact(session,folder=None,testcases=None):
    descendants=[]
    if folder:
        descendants=folder_descendants(session,folder)
        testcases=session.query(TestCase).filter(TestCase.folder_id.in_([folder.id]+[f.id for f in descendants])).all()
    testcases=testcases or []
    ids=[t.system_id for t in testcases]
    rows=session.query(TaskTestCase).filter(TaskTestCase.testcase_id.in_(ids)).all() if ids else []
    plan=require(session,ProjectPlan,folder.plan_id if folder else testcases[0].plan_id)
    return dict(name=folder.name if folder else testcases[0].configured_name,names=[t.configured_name for t in testcases],descendant_folder_count=len(descendants),testcase_count=len(testcases),affected_task_count=len({r.task_id for r in rows}),task_testcase_count=len(rows),requires_acknowledgement=bool(folder and (testcases or descendants)))

def delete_content(session,main_program_dir,data,folder=None,testcases=None,folders=None,require_reason=False):
    preserved=[]
    if folders is not None:
        deleting={}
        for item in folders:
            deleting[item.id]=item
            for child in folder_descendants(session,item):deleting[child.id]=child
        folder_ids=set(deleting)
        combined={tc.system_id:tc for tc in (testcases or [])}
        for tc in session.query(TestCase).filter(TestCase.folder_id.in_(folder_ids)).all():
            if data.get('keep_cases') is True:
                combined.pop(tc.system_id,None)
                parent=tc.folder_id
                while parent in deleting:
                    parent=deleting[parent].parent_id
                preserved.append((tc,session.get(PlanFolder,parent) if parent else None))
            else:
                combined[tc.system_id]=tc
        testcases=list(combined.values())
        plan_id=folders[0].plan_id if folders else testcases[0].plan_id
        memberships=session.query(TaskTestCase).filter(TaskTestCase.testcase_id.in_(combined)).all() if combined else []
        preview=dict(name='Selected items',names=[tc.configured_name for tc in testcases],descendant_folder_count=len(deleting),testcase_count=len(testcases),affected_task_count=len({r.task_id for r in memberships}),task_testcase_count=len(memberships),requires_acknowledgement=bool(folders))
    else:
        preview=impact(session,folder,testcases)
        descendants=folder_descendants(session,folder) if folder else []
        deleting={f.id:f for f in ([folder]+descendants if folder else [])}
        if folder:testcases=session.query(TestCase).filter(TestCase.folder_id.in_(deleting)).all()
        plan_id=folder.plan_id if folder else testcases[0].plan_id
    if data.get('confirm') is not True:raise StateError('Impact confirmation is required')
    if preview['requires_acknowledgement'] and data.get('acknowledgement') is not True:raise StateError('I understand acknowledgement is required')
    unlocked(session,plan_id)
    from execution_safety import live
    affected = session.query(TaskTestCase).filter(TaskTestCase.testcase_id.in_([c.system_id for c in testcases]))
    if any(live(session,row.task_id) for row in affected):
        raise StateError('Resolve resource locks before deleting Case evidence.',409)
    if require_reason:
        reason=data.get('reason','')
        if not isinstance(reason,str) or (testcases and not reason.strip()):
            raise StateError('Enter a reason for deleting Test Cases.')
        session.info['plan_deletion_reason']=reason.strip()
    root=(Path(main_program_dir)/'testcase_database'/'scripts').resolve()
    recovery=root/'.delete-recovery'/str(uuid.uuid4()); staged=[]
    try:
        for tc,parent in preserved:
            assign_folder(session,tc,parent)
        for tc in testcases:
            source=(root/tc.script_path.split('.')[-1]).resolve()
            if source.parent!=root: raise StateError('Invalid executable directory')
            if source.exists():
                recovery.mkdir(parents=True,exist_ok=True)
                target=recovery/source.name; shutil.move(str(source),str(target)); staged.append((source,target))
        ids=[tc.system_id for tc in testcases]
        deleted_folder_ids=set(deleting)
        surviving_folder_ids={tc.folder_id for tc in testcases if tc.folder_id} - deleted_folder_ids
        session.query(TaskTestCase).filter(TaskTestCase.testcase_id.in_(ids)).delete(synchronize_session=False)
        for tc in testcases: session.delete(tc)
        session.flush()
        for folder_id in sorted(surviving_folder_ids):
            normalize(session.query(TestCase).filter_by(folder_id=folder_id).order_by(TestCase.position,TestCase.system_id).all())
        parents={item.parent_id for item in deleting.values()}-set(deleting)
        def delete_depth(item):
            depth=0;parent=item.parent_id
            while parent in deleting:depth+=1;parent=deleting[parent].parent_id
            return depth
        for item in sorted(deleting.values(),key=delete_depth,reverse=True):
            session.delete(item);session.flush()
        for parent in parents:normalize(siblings(session,plan_id,parent))
        session.commit()
    except Exception as error:
        session.rollback(); restore_errors=[]
        for source,target in reversed(staged):
            try: shutil.move(str(target),str(source))
            except Exception as restoration:
                try: target.replace(source)
                except OSError:
                    # Preserve recoverable data when the filesystem itself is unavailable.
                    restore_errors.append(f'{target}: {restoration}')
        if restore_errors: raise RuntimeError('Deletion rolled back; file recovery required: '+'; '.join(restore_errors)) from error
        raise
    if recovery.exists():
        try: shutil.rmtree(recovery)
        except OSError:
            import logging
            logging.exception('Committed deletion recovery cleanup pending: %s',recovery)
    return preview

def migrate_block_status(conn):
    """Expand the old SQLite CHECK while preserving every row, index and trigger."""
    ddl=conn.exec_driver_sql("SELECT sql FROM sqlite_master WHERE type='table' AND name='task_testcases'").scalar()
    if not ddl or 'ck_task_status' not in ddl or "'Error'" in ddl:
        return
    import re
    updated=re.sub(r"status IN \([^)]*\)", "status IN ('TBD','Running','Passed','Failed','Block','CP','C-PASS','Error')", ddl, count=1, flags=re.I)
    if updated==ddl: raise ValueError('Unrecognized Task status constraint')
    updated=re.sub(r'CREATE TABLE\s+(?:"task_testcases"|task_testcases)(?=\s*\()', 'CREATE TABLE task_testcases_block_migration', updated, count=1, flags=re.I)
    if updated==ddl or 'CREATE TABLE task_testcases_block_migration' not in updated: raise ValueError('Unrecognized Task table schema')
    extra=list(conn.exec_driver_sql("SELECT sql FROM sqlite_master WHERE tbl_name='task_testcases' AND type IN ('index','trigger') AND sql IS NOT NULL"))
    columns=[row[1] for row in conn.exec_driver_sql('PRAGMA table_info(task_testcases)')]
    names=','.join('"'+name+'"' for name in columns)
    conn.exec_driver_sql(updated)
    conn.exec_driver_sql(f'INSERT INTO task_testcases_block_migration ({names}) SELECT {names} FROM task_testcases')
    conn.exec_driver_sql('DROP TABLE task_testcases')
    conn.exec_driver_sql('ALTER TABLE task_testcases_block_migration RENAME TO task_testcases')
    for (sql,) in extra: conn.exec_driver_sql(sql)


def migrate_case_versions(conn):
    """Replace name-only uniqueness, preserving IDs, dependent rows and indexes."""
    ddl=conn.exec_driver_sql("SELECT sql FROM sqlite_master WHERE type='table' AND name='testcases'").scalar()
    if not ddl:return
    conn.exec_driver_sql('DROP INDEX IF EXISTS uq_testcases_plan_normalized_name')
    key_columns = 'plan_id, normalized_name, note_key' if 'note_key' in ddl else 'plan_id, normalized_name'
    if 'note_key' in ddl:
        indexed = [r[2] for r in conn.exec_driver_sql("PRAGMA index_info('uq_testcases_plan_name_version')")]
        if indexed and 'note_key' not in indexed:
            conn.exec_driver_sql('DROP INDEX uq_testcases_plan_name_version')
    version_index = f"CREATE UNIQUE INDEX IF NOT EXISTS uq_testcases_plan_name_version ON testcases({key_columns}, coalesce(modified_at, ''))"
    if 'uq_testcases_plan_normalized_name' not in ddl:
        conn.exec_driver_sql(version_index)
        return
    if conn.exec_driver_sql('PRAGMA foreign_keys').scalar():raise ValueError('Migration requires foreign keys disabled outside the transaction')
    import re
    updated=re.sub(r',\s*CONSTRAINT uq_testcases_plan_normalized_name UNIQUE \(plan_id, normalized_name\)', '', ddl)
    if updated==ddl:raise ValueError('Unrecognized Test Case name constraint')
    updated=re.sub(r'CREATE TABLE\s+testcases', 'CREATE TABLE testcases_version_migration',updated,count=1,flags=re.I)
    if 'CREATE TABLE testcases_version_migration' not in updated:raise ValueError('Unrecognized Test Case schema')
    extra=list(conn.exec_driver_sql("SELECT sql FROM sqlite_master WHERE tbl_name='testcases' AND type IN ('index','trigger') AND sql IS NOT NULL"))
    names=','.join('"'+r[1]+'"' for r in conn.exec_driver_sql('PRAGMA table_info(testcases)'))
    conn.exec_driver_sql(updated)
    conn.exec_driver_sql(f'INSERT INTO testcases_version_migration ({names}) SELECT {names} FROM testcases')
    conn.exec_driver_sql('DROP TABLE testcases')
    conn.exec_driver_sql('ALTER TABLE testcases_version_migration RENAME TO testcases')
    for (sql,) in extra:conn.exec_driver_sql(sql)
    conn.exec_driver_sql(version_index)


def migrate_current_state(engine,log_path):
    """Atomic SQLite schema/data migration; no writes outside this engine's DB."""
    messages=[]
    with engine.connect() as conn:
        foreign_keys=conn.exec_driver_sql('PRAGMA foreign_keys').scalar();conn.commit()
        conn.exec_driver_sql('PRAGMA foreign_keys=OFF');conn.commit()
        conn.exec_driver_sql('BEGIN IMMEDIATE')
        try:
            migrate_block_status(conn)
            columns={'project_plans':{'folders_migrated':'BOOLEAN NOT NULL DEFAULT 0'},'testcases':{'folder_id':'TEXT'},'tasks':{'execution_active':'BOOLEAN NOT NULL DEFAULT 0','execution_selection':'TEXT','execution_token':'TEXT','execution_worker_id':'TEXT','execution_stop_requested':'BOOLEAN NOT NULL DEFAULT 0'},'task_testcases':{'result_note':'TEXT','manual_override_json':'TEXT','result_json':'TEXT','log_text':'TEXT','api_log_text':'TEXT'}}
            for table, additions in columns.items():
                present={r[1] for r in conn.exec_driver_sql(f'PRAGMA table_info({table})')}
                for name,kind in additions.items():
                    if name not in present: conn.exec_driver_sql(f'ALTER TABLE {table} ADD COLUMN {name} {kind}')
            for table, additions in {
                'testcases': {'case_note': "TEXT NOT NULL DEFAULT ''", 'note_key': "TEXT NOT NULL DEFAULT ''", 'script_kind': "TEXT NOT NULL DEFAULT 'steps'", 'modified_at': 'TEXT',
                              'repository_id': 'TEXT', 'settings_json': "TEXT NOT NULL DEFAULT '{}'",
                              'settings_revision': 'INTEGER NOT NULL DEFAULT 0'},
                'task_testcases': {'duration_ms': 'INTEGER', 'needs_retest': 'BOOLEAN NOT NULL DEFAULT 0', 'retest_reasons': 'JSON'},
            }.items():
                present={r[1] for r in conn.exec_driver_sql(f'PRAGMA table_info({table})')}
                for name,kind in additions.items():
                    if name not in present: conn.exec_driver_sql(f'ALTER TABLE {table} ADD COLUMN {name} {kind}')
            if any(row[1] == 'family_id' for row in conn.exec_driver_sql('PRAGMA table_info(testcases)')):
                conn.exec_driver_sql('ALTER TABLE testcases DROP COLUMN family_id')
            migrate_case_versions(conn)
            RepositoryCase.__table__.create(conn, checkfirst=True)
            PlanFolder.__table__.create(conn,checkfirst=True)
            with Session(bind=conn,join_transaction_mode='rollback_only') as session:
                original_count=session.query(TestCase).count()
                for plan in session.query(ProjectPlan).all():
                    try: order=json.loads(plan.category_order or '[]')
                    except (ValueError,TypeError): order=[]
                    if not isinstance(order,list): order=[]
                    def root(name):
                        existing=next((f for f in siblings(session,plan.id,None) if f.normalized_name==name.strip().casefold()),None)
                        if existing: return existing
                        f=create_folder(session,plan.id,name); messages.append(f'created folder {plan.id} {f.path}'); return f
                    # Existing migrated rows keep placement. Legacy structures are read only on first migration.
                    pending=session.query(TestCase).filter_by(plan_id=plan.id,folder_id=None).order_by(TestCase.position,TestCase.system_id).all() if not plan.folders_migrated else []
                    convert_legacy_structure=not plan.folders_migrated
                    if convert_legacy_structure or pending:
                        for name in order if convert_legacy_structure else []:
                            if isinstance(name,str) and name.strip() and '/' not in name and '\\' not in name: root(name)
                        for tc in pending:
                            name=tc.category_obj.name.strip() if tc.category_obj and tc.category_obj.name else ''
                            if name and '/' not in name and '\\' not in name: root(name)
                        legacy=session.query(PlanSubfolder).filter_by(plan_id=plan.id).order_by(PlanSubfolder.position,PlanSubfolder.id).all() if convert_legacy_structure else []
                        mapping={}; ambiguous=set()
                        for sub in legacy:
                            custom=root('Custom'); key=(sub.subfolder_name or '').strip().casefold()
                            if not key or '/' in key or '\\' in key: ambiguous.add(sub.id); continue
                            matches=[x for x in legacy if (x.subfolder_name or '').strip().casefold()==key]
                            folder=next((f for f in siblings(session,plan.id,custom.id) if f.normalized_name==key),None)
                            if folder is None:
                                folder=create_folder(session,plan.id,sub.subfolder_name,custom.id); messages.append(f'created folder {plan.id} {folder.path}')
                            if len(matches)>1: ambiguous.update(x.id for x in matches)
                            mapping[sub.id]=folder
                        for tc in pending:
                            category=tc.category_obj.name.strip() if tc.category_obj and tc.category_obj.name else ''
                            invalid=not category or '/' in category or '\\' in category
                            if tc.subfolder_id:
                                invalid=category.casefold()!='custom' or tc.subfolder_id not in mapping or tc.subfolder_id in ambiguous
                                folder=root('Custom') if invalid else mapping[tc.subfolder_id]
                            else: folder=root('Custom') if invalid else root(category)
                            tc.folder_id=folder.id
                            messages.append(f'{"redirected" if invalid else "moved"} testcase {plan.id}/{tc.system_id} -> {folder.path}')
                        session.flush()
                        for f in session.query(PlanFolder).filter_by(plan_id=plan.id):
                            normalize(session.query(TestCase).filter_by(folder_id=f.id).order_by(TestCase.position,TestCase.system_id).all())
                    plan.folders_migrated=True
                from models import ExecutionBatch, ExecutionEvent
                import execution_batch
                ExecutionBatch.__table__.create(conn,checkfirst=True)
                ExecutionEvent.__table__.create(conn,checkfirst=True)
                import execution_safety as safety
                from models import ResourceLock, SafetyEvent
                ResourceLock.__table__.create(conn,checkfirst=True)
                SafetyEvent.__table__.create(conn,checkfirst=True)
                for row in session.query(TaskTestCase):
                    if row.status != 'CP': row.status=canonical_status(row.status)
                    if row.status=='Running' and not session.get(ExecutionBatch,row.task_id): row.status='TBD'
                    task=session.get(Task,row.task_id); tc=session.get(TestCase,row.testcase_id)
                    if not task or not tc or task.plan_id!=tc.plan_id: raise ValueError(f'Invalid Task ownership {row.task_id}/{row.testcase_id}')
                session.flush()
                for tc in session.query(TestCase):
                    if tc.folder_id is not None and (not tc.folder_obj or tc.folder_obj.plan_id!=tc.plan_id): raise ValueError(f'Invalid testcase ownership {tc.plan_id}/{tc.system_id}')
                sibling_keys=set()
                for f in session.query(PlanFolder):
                    key=(f.plan_id,f.parent_id,f.name.strip().casefold())
                    if key in sibling_keys or f.normalized_name!=key[2]: raise ValueError(f'Invalid folder name {f.plan_id}/{f.id}')
                    sibling_keys.add(key)
                    if f.parent and f.parent.plan_id!=f.plan_id: raise ValueError(f'Invalid folder ownership {f.plan_id}/{f.id}')
                    ancestors=set();cursor=f
                    while cursor:
                        if cursor.id in ancestors:raise ValueError('Folder cycle detected')
                        ancestors.add(cursor.id);cursor=cursor.parent
                if session.query(TestCase).count()!=original_count: raise ValueError('Testcase count changed during migration')
                for task in session.query(Task):
                    if session.get(ExecutionBatch, task.id): continue
                    if task.execution_active: safety.startup(session,task,None)
                    task.execution_active=False; task.execution_selection=None; task.execution_token=None; task.execution_stop_requested=False; task.execution_worker_id=None
                execution_batch.restore(session)
                session.flush()
            conn.exec_driver_sql('CREATE UNIQUE INDEX IF NOT EXISTS uq_task_scope ON task_testcases(task_id,testcase_id)')
            conn.exec_driver_sql('DROP TABLE IF EXISTS task_execution_attempts')
            if list(conn.exec_driver_sql('PRAGMA foreign_key_check')):raise ValueError('Migration foreign key validation failed')
            conn.commit()
        except Exception:
            conn.rollback(); raise
        finally:
            conn.exec_driver_sql('PRAGMA foreign_keys='+('ON' if foreign_keys else 'OFF'));conn.commit()
    path=Path(log_path); path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('a',encoding='utf-8') as log:
        log.write('\n'.join(messages)+('\n' if messages else 'migration validated; no placement changes\n'))

def request_session(factory):
    from flask import g, has_request_context
    return g.plan_write_session if has_request_context() and hasattr(g,'plan_write_session') else factory()

def install_routes(app, runtime):
    from flask import request, jsonify, g
    from functools import wraps
    from models import ExecutionBatch
    import execution_batch as batches
    import execution_safety as safety

    @app.before_request
    def reserve_plan_write():
        if request.method not in ('POST','PUT','PATCH','DELETE'): return
        if request.endpoint in ('handle_input','stop_testcase','manage_settings'): return
        session=runtime['DbSession'](); g.plan_write_session=session
        try:
            begin_write(session)
            data=request.get_json(silent=True) or {}; args=request.view_args or {}; plans=set()
            for source in (data,args):
                if source.get('plan_id'): plans.add(source['plan_id'])
                if source.get('task_id'):
                    task = session.get(Task, source['task_id'])
                    if task is not None:
                        plans.add(task.plan_id)
                    else:
                        from models import PlanningTask
                        if request.endpoint not in ('handle_task', 'update_task_schedule') or session.get(PlanningTask, source['task_id']) is None:
                            require(session, Task, source['task_id'])
                for key in ('tc_id','system_id','original_id','testcase_id'):
                    if source.get(key): plans.add(require(session,TestCase,source[key]).plan_id)
                if source.get('folder_id') and request.endpoint not in ('repository_import','repository_case_move','repository_folder_add_to_plan','repository_folder_modify','repository_batch','repository_resort'): plans.add(require(session,PlanFolder,source['folder_id']).plan_id)
            if request.endpoint=='save_projects':
                for project in data.get('projects',[]):
                    for plan in project.get('plans',[]):
                        if session.get(ProjectPlan,plan.get('id')): plans.add(plan['id'])
            if request.endpoint in ('delete_project','rename_project','rename_plan'):
                project_id=data.get('project_id') or data.get('id')
                if not project_id and (data.get('project') or data.get('old_name')):
                    from models import Project
                    project=session.query(Project).filter_by(name=data.get('project') or data.get('old_name')).first()
                    project_id=project.id if project else None
                plans.update(p.id for p in session.query(ProjectPlan).filter_by(project_id=project_id))
                if request.endpoint == 'delete_project' and any(safety.live(session,t.id)
                        for t in session.query(Task).filter(Task.plan_id.in_(plans))):
                    raise StateError('Resolve resource locks before deleting the project.',409)
            if request.endpoint=='run_testcase' and not data.get('task_id'):
                for plan_id in plans: unlocked(session,plan_id)
            execution={'current_start','current_finish','current_stop','current_case_stop','current_result','save_results','annotate_task_tc','run_testcase','single_update','current_task_settings'}
            execution.update({'safety_action','resume_batch','update_selection','current_scope_patch'})
            if request.endpoint in ('current_finish','current_result','save_results','annotate_task_tc','current_case_stop'):
                key=args.get('task_id') or data.get('task_id')
                if key and session.get(ExecutionBatch,key):
                    raise StateError('Server-managed execution owns this Task.',409)
            if request.endpoint not in execution:
                for plan_id in plans: unlocked(session,plan_id)
            operation = plan_history.OPERATIONS.get(request.endpoint)
            if operation:
                target = args.get('plan_id') or data.get('plan_id')
                if request.endpoint == 'current_folder' and request.method == 'DELETE':
                    operation = 'Remove folder'
                for identity in ([target] if target else plans):
                    plan_history.watch(session, identity, operation)
        except Exception as e:
            session.rollback(); return jsonify(error=str(e)),getattr(e,'code',500)

    @app.teardown_request
    def release_plan_write(error):
        session=g.pop('plan_write_session',None)
        if session: session.close()

    def route(rule,methods,endpoint=None):
        def decorate(fn):
            @wraps(fn)
            def handle(**kwargs):
                session=request_session(runtime['DbSession'])
                try: return fn(session,request.get_json(silent=True) or {},**kwargs)
                except Exception as e:
                    session.rollback(); return jsonify(error=str(e)),getattr(e,'code',500)
                finally: session.close()
            name=endpoint or fn.__name__
            if name in app.view_functions: app.view_functions[name]=handle
            else: app.add_url_rule(rule,name,handle,methods=methods)
            return handle
        return decorate

    @route('/api/plans/<plan_id>/history',['GET'])
    def current_plan_history(s,data,plan_id):
        require(s, ProjectPlan, plan_id)
        return jsonify(plan_history.entries(s, plan_id))

    @route('/api/plans/<plan_id>/folders',['GET','POST'])
    def current_folders(s,data,plan_id):
        require(s,ProjectPlan,plan_id)
        if request.method=='GET': return jsonify([f.to_dict() for f in s.query(PlanFolder).filter_by(plan_id=plan_id).order_by(PlanFolder.position,PlanFolder.id)])
        f=create_folder(s,plan_id,data.get('name'),data.get('parent_id')); result=f.to_dict(); s.commit(); return jsonify(result),201

    @route('/api/folders/<folder_id>',['PATCH','DELETE'])
    def current_folder(s,data,folder_id):
        if request.method=='DELETE': return jsonify(status='ok',impact=delete_content(s,runtime['MAIN_PROGRAM_DIR'],data,folder=require(s,PlanFolder,folder_id)))
        result=change_folder(s,folder_id,data).to_dict(); s.commit(); return jsonify(result)

    @route('/api/plans/<plan_id>/folders/reorder',['POST'])
    def current_folder_reorder(s,data,plan_id):
        unlocked(s,plan_id); rows=siblings(s,plan_id,data.get('parent_id')); ids=data.get('folder_ids',data.get('ids',[]))
        if len(ids)!=len(set(ids)) or set(ids)!={f.id for f in rows}: raise StateError('Supply exactly the complete sibling collection')
        by_id={f.id:f for f in rows}; normalize([by_id[i] for i in ids]); s.commit(); return jsonify(status='ok')

    @route('/api/folders/<folder_id>/impact',['GET'])
    def current_folder_impact(s,data,folder_id): return jsonify(impact(s,folder=require(s,PlanFolder,folder_id)))

    @route('/api/testcases/<tc_id>/impact',['GET'])
    def current_testcase_impact(s,data,tc_id): return jsonify(impact(s,testcases=[require(s,TestCase,tc_id)]))

    @route('/api/testcases/<tc_id>',['DELETE'])
    def current_testcase_delete(s,data,tc_id): return jsonify(status='ok',impact=delete_content(s,runtime['MAIN_PROGRAM_DIR'],data,testcases=[require(s,TestCase,tc_id)]))

    @route('/api/testcases/<tc_id>',['PATCH'],endpoint='patch_testcase')
    def current_testcase_patch(s,data,tc_id):
        tc=require(s,TestCase,tc_id); unlocked(s,tc.plan_id)
        if 'tc_name' in data or 'display_name' in data:
            name=str(data.get('tc_name',data.get('display_name'))).strip()
            if not name: raise StateError('Testcase name is required')
            duplicate=s.query(TestCase).filter_by(plan_id=tc.plan_id,normalized_name=name.casefold(),note_key=tc.note_key,modified_at=tc.modified_at).first()
            if duplicate and duplicate.system_id!=tc_id: raise StateError('TC already exists',409)
            tc.display_name=name
        if any(k in data for k in ('folder_id','folder_path','category','custom_subfolder')): assign_folder(s,tc,resolve_folder(s,tc.plan_id,data))
        if 'selected' in data: tc.selected=bool(data['selected'])
        s.flush(); result=tc.to_dict(); s.commit(); return jsonify(result)

    @route('/api/plans/<plan_id>/items/delete',['POST'])
    def current_delete_selection(s,data,plan_id):
        return delete_selection(s,data,plan_id)

    def delete_selection(s,data,plan_id,require_reason=False):
        unlocked(s,plan_id)
        folder_ids=data.get('folder_ids',[]);case_ids=data.get('case_ids',[])
        if not isinstance(folder_ids,list) or not isinstance(case_ids,list) or not(folder_ids or case_ids) or any(not isinstance(i,str) or not i for i in folder_ids+case_ids):raise StateError('Select folders or Test Cases')
        folders=[require(s,PlanFolder,i) for i in dict.fromkeys(folder_ids)]
        cases=[require(s,TestCase,i) for i in dict.fromkeys(case_ids)]
        if any(f.plan_id!=plan_id for f in folders) or any(c.plan_id!=plan_id for c in cases):raise StateError('Selection belongs to another Plan')
        return jsonify(status='ok',impact=delete_content(s,runtime['MAIN_PROGRAM_DIR'],data,folders=folders,testcases=cases,require_reason=require_reason))

    @route('/api/plans/<plan_id>/items/remove',['POST'])
    def remove_with_folder_policy(s,data,plan_id):
        if not isinstance(data.get('keep_cases'),bool):
            raise StateError('Choose how to handle folder contents')
        return delete_selection(s,data,plan_id,require_reason=True)

    @route('/api/plans/<plan_id>/items/move',['POST'])
    def current_move_selection(s,data,plan_id):
        unlocked(s,plan_id)
        folder_ids=data.get('folder_ids',[]);case_ids=data.get('case_ids',[])
        if not isinstance(folder_ids,list) or not isinstance(case_ids,list) or not(folder_ids or case_ids) or any(not isinstance(i,str) or not i for i in folder_ids+case_ids):
            raise StateError('Select folders or Test Cases')
        folders=[require(s,PlanFolder,i) for i in dict.fromkeys(folder_ids)]
        cases=[require(s,TestCase,i) for i in dict.fromkeys(case_ids)]
        if any(f.plan_id!=plan_id for f in folders) or any(c.plan_id!=plan_id for c in cases):raise StateError('Selection belongs to another Plan')
        covered=set()
        for f in folders:covered.update([f.id]+[child.id for child in folder_descendants(s,f)])
        roots=[f for f in folders if f.parent_id not in covered]
        direct=[c for c in cases if c.folder_id not in covered]
        target=require(s,PlanFolder,data['folder_id']) if data.get('folder_id') else None
        if target and target.plan_id!=plan_id:raise StateError('Destination belongs to another Plan')
        if target and target.id in covered:raise StateError('Cannot move selection into its own folder tree',409)
        anchor=None
        mixed=None
        destination_id=target.id if target else None
        if 'anchor_kind' in data:
            children=siblings(s,plan_id,destination_id)
            rows=co.plan_rows(s,plan_id,s.query(TestCase).filter_by(plan_id=plan_id,folder_id=destination_id))
            try:
                mixed=co.tree_insertion(s,'plan:'+plan_id,destination_id,[f.id for f in children],
                    [c.system_id for c in rows],['folder:'+f.id for f in roots]+[c.system_id for c in direct],data)
            except ValueError as error:
                raise StateError(str(error))
        elif 'relative_to' in data or 'insertion' in data:
            anchor=require(s,TestCase,data.get('relative_to'))
            if roots or data.get('insertion') not in ('before','after') or anchor.plan_id!=plan_id or anchor.folder_id!=(target.id if target else None) or anchor.system_id in case_ids:raise StateError('Choose another Test Case in the destination folder')
        for folder in roots:change_folder(s,folder.id,{'parent_id':target.id if target else None})
        ids=[c.system_id for c in direct]
        ordered=co.plan_rows(s,plan_id,s.query(TestCase).filter(TestCase.plan_id==plan_id,TestCase.folder_id==(target.id if target else None),TestCase.system_id.notin_(ids)).all())
        for case in direct:
            co.forget(s,'plan:'+plan_id,case.folder_id,ids);assign_folder(s,case,target)
        if mixed is not None:
            children={'folder:'+f.id:f for f in siblings(s,plan_id,destination_id)}
            normalize([children[key] for key in mixed if key in children])
            by_id={c.system_id:c for c in ordered+direct}
            normalize([by_id[key] for key in mixed if key in by_id])
            co.save(s,'plan:'+plan_id,destination_id,mixed,tree=True)
        elif direct:
            index=next(i for i,c in enumerate(ordered) if c.system_id==anchor.system_id)+(data['insertion']=='after') if anchor else len(ordered)
            ordered[index:index]=direct;normalize(ordered);co.save(s,'plan:'+plan_id,target.id if target else None,[c.system_id for c in ordered])
        s.commit();return jsonify(status='ok',moved_folders=len(roots),moved_cases=len(direct))

    @route('/api/plans/<plan_id>/testcases/move',['POST'],endpoint='move_plan_testcases')
    def current_move(s,data,plan_id):
        unlocked(s,plan_id); ids=data.get('testcase_ids',data.get('ids',[]))
        if not isinstance(ids,list) or not ids or len(ids)!=len(set(ids)): raise StateError('Select unique testcase IDs')
        rows=[require(s,TestCase,i) for i in ids]
        if any(t.plan_id!=plan_id for t in rows): raise StateError('Testcase belongs to another Plan')
        destination=dict(data)
        if not any(k in destination for k in ('folder_id','folder_path')): destination['folder_path']=data.get('target_key','Custom').replace('custom:','Custom/').replace('category:','')
        f=None if 'folder_id' in data and data['folder_id'] is None else resolve_folder(s,plan_id,destination)
        destination_id=f.id if f else None
        relative=None
        if 'relative_to' in data or 'insertion' in data:
            if not isinstance(data.get('relative_to'),str) or data.get('insertion') not in ('before','after'):
                raise StateError('Supply a relative testcase and before/after insertion')
            relative=require(s,TestCase,data['relative_to'])
            if relative.system_id in ids or relative.plan_id!=plan_id or relative.folder_id!=destination_id:
                raise StateError('Relative testcase must be another testcase in the destination Plan and folder')
        ordered=co.plan_rows(s,plan_id,s.query(TestCase).filter(TestCase.plan_id==plan_id,TestCase.folder_id==destination_id,TestCase.system_id.notin_(ids)).all())
        for tc in rows:
            co.forget(s,'plan:'+plan_id,tc.folder_id,ids)
            assign_folder(s,tc,f)
        if relative:
            position=next(i for i,tc in enumerate(ordered) if tc.system_id==relative.system_id)+(data['insertion']=='after')
            ordered[position:position]=rows
            normalize(ordered)
            co.save(s,'plan:'+plan_id,destination_id,[tc.system_id for tc in ordered])
        result=dict(status='ok',folder_id=destination_id,moved=len(rows)); s.commit(); return jsonify(result)

    @route('/api/plans/<plan_id>/testcases/reorder',['POST'],endpoint='reorder_plan_testcases')
    def current_case_reorder(s,data,plan_id):
        unlocked(s,plan_id); folder=None if 'folder_id' in data and data['folder_id'] is None else resolve_folder(s,plan_id,data)
        folder_id=folder.id if folder else None
        rows=s.query(TestCase).filter_by(plan_id=plan_id,folder_id=folder_id).all(); ids=data.get('testcase_ids',data.get('ids',data.get('order')))
        if not isinstance(ids,list): raise StateError('Supply testcase IDs as a list')
        if len(ids)!=len(set(ids)) or set(ids)!={r.system_id for r in rows}: raise StateError('Supply exactly the folder testcase collection')
        by_id={r.system_id:r for r in rows}; normalize([by_id[i] for i in ids]); co.save(s,'plan:'+plan_id,folder_id,ids); s.commit(); return jsonify(status='ok')

    @route('/api/plans/<plan_id>/testcases/resort',['POST'])
    def current_case_resort(s,data,plan_id):
        unlocked(s,plan_id)
        folder_id=data.get('folder_id') or None
        if folder_id and require(s,PlanFolder,folder_id).plan_id!=plan_id: raise StateError('Folder belongs to another Plan')
        children=defaultdict(list)
        for folder in s.query(PlanFolder).filter_by(plan_id=plan_id):
            children[folder.parent_id].append(folder)
        pending=[folder_id]
        sorted_folders=[]
        while pending:
            parent=pending.pop()
            sorted_folders.append(parent)
            folders=children[parent]
            normalize(sorted(folders,key=lambda f:(co.natural_key(f.name),f.id)))
            pending.extend(f.id for f in folders)

        overrides=s.query(CaseListOrder).filter_by(scope='plan:'+plan_id)
        cases=s.query(TestCase).filter_by(plan_id=plan_id)
        if folder_id is not None:
            overrides=overrides.filter(CaseListOrder.folder.in_(sorted_folders))
            cases=cases.filter(TestCase.folder_id.in_(sorted_folders))
        overrides.delete(synchronize_session=False)
        for _,rows in groupby(co.plan_rows(s,plan_id,cases),key=lambda tc:tc.folder_id):
            normalize(rows)
        s.commit(); return jsonify(status='ok')

    @route('/api/tasks/<task_id>/testcases/import',['POST'],endpoint='import_task_testcases')
    def current_scope(s,data,task_id):
        replace_scope(s,task_id,data.get('testcases',[])); s.commit(); return jsonify(status='ok')

    @route('/api/tasks/<task_id>/selection',['PATCH'])
    def update_selection(s,data,task_id):
        task=require(s,Task,task_id)
        batches.assert_idle(task)
        changes=data.get('changes')
        if not isinstance(changes,dict) or any(type(value) is not bool for value in changes.values()):
            raise StateError('Supply testcase IDs and boolean selections')
        rows=s.query(TaskTestCase).filter_by(task_id=task_id).all()
        if changes.keys() - {row.testcase_id for row in rows}:
            raise StateError('Test Case outside Task scope',409)
        for row in rows:
            if row.testcase_id in changes:
                row.selected=changes[row.testcase_id]
        s.commit()
        return jsonify(status='ok')

    @route('/api/task_testcases/<task_id>/<tc_id>',['PATCH'],endpoint='patch_task_testcase')
    def current_scope_patch(s,data,task_id,tc_id):
        task=require(s,Task,task_id); batches.assert_idle(task)
        row=s.query(TaskTestCase).filter_by(task_id=task_id,testcase_id=tc_id).first()
        if row is None: raise StateError('Task testcase not found',404)
        if 'selected' in data: row.selected=bool(data['selected'])
        s.commit(); return jsonify(status='ok')

    @route('/api/tasks/<task_id>/testcases/<tc_id>/status',['PATCH'])
    def current_manual_status(s,data,task_id,tc_id):
        result=set_manual_status(s,task_id,tc_id,data); s.commit(); return jsonify(result)

    @route('/api/tasks/<task_id>/testcases/<tc_id>/logs',['GET'])
    def current_case_logs(s,data,task_id,tc_id):
        view = request.args.get('structured') if request.args.get('text_only') != '1' else None
        if view in ('1', 'preview') and not s.in_transaction():
            s.execute(text('BEGIN'))
        task,row,tc=live_task_case(s,task_id,tc_id)
        batch=s.get(ExecutionBatch,task.id) if task.execution_active else None
        if view in ('1', 'preview'):
            from log_snapshot import snapshot
            payload = snapshot(s, task, row, tc, batch, runtime.get('WORKSPACE_DIR'), view == 'preview')
            if 'if_run' in request.args and request.args['if_run'] != payload['run_id']:
                raise StateError('The selected execution has changed.', 409)
            response = jsonify(payload)
            response.headers['Cache-Control'] = 'no-store'
            return response
        if batch and batch.phase=='Interrupted' and batches.status(batch)['current_case_id']==tc_id:
            response = dict(log_text=batches.log_text(batch,runtime['WORKSPACE_DIR']),api_log_text='',case_name=tc.configured_name)
            if request.args.get('text_only') != '1':
                history = batches.events(s, batch, tc_id)
                if any(e.get('type') == 'begin' for e in history):
                    from case_steps import progress
                    from case_events import PlatformError
                    try:
                        state = progress(batch.snapshots[batch.cursor]['metadata']['test_method'], history, 'Interrupted')
                        state.pop('status')  # An interruption is not a final verdict.
                        response['progress'] = state
                    except PlatformError:
                        response['progress'] = dict(error='Platform Error')
            return jsonify(response)
        if request.args.get('text_only') == '1':
            evidence = json.loads(row.result_json) if row.result_json else {}
            log_name = evidence.get('case_name') or (tc.display_name if row.executed_at or row.log_text else tc.configured_name)
            return jsonify(id=tc.system_id, task_id=task.id, case_name=log_name,
                           log_text=test_log_text(row.log_text,row.api_log_text))
        return jsonify(task_case_dict(row,tc))

    @route('/api/tasks/<task_id>/summary',['GET'])
    def current_summary(s,data,task_id):
        # SQLite legacy transaction mode otherwise starts no snapshot for SELECT.
        if not s.in_transaction():
            s.execute(text('BEGIN'))
        result = summary(s,task_id,runtime['MAIN_PROGRAM_DIR'],include_evidence=False)
        task = require(s, Task, task_id)
        worker_id = task.execution_worker_id
        batch = s.get(ExecutionBatch,task_id)
        result.update(batches.info(batch))
        if batch:
            lock = safety.live(s,task.id)
            item = safety.top(lock) if lock else None
            if batch.phase == 'Interrupted':
                result['can_restart'] = not item and not batches.unresolved(safety.history(s,batch))
            if lock and (lock.intervention or lock.pending_result or lock.orphan or
                         safety.waived(lock) or (item and item['state'] != 'Pending')):
                result['can_resume'] = False
                result['provisional_status'] = safety.provisional(lock)
            if batch.recovery == 'safety_resume':
                result['current_case_id'] = None
        if result.get('execution_phase'):
            result['execution_id']=task.execution_token
            if result['execution_phase']=='Interrupted':
                for item in result['testcases']:
                    if item['id']==result['current_case_id']: item['status']='Interrupted'
        result['stop_requested']=bool(task.execution_stop_requested)
        run = runtime['run_sessions'].get(worker_id)
        if run and not run.get('closed') and run.get('activity_at'):
            result['activity'] = dict(session_id=worker_id, case_id=run['testcase_id'],
                                      at_ms=int(run['activity_at'] * 1000))
            if 'started_ns' in run:
                result['activity']['elapsed_ms'] = run.get('duration_ms', (time.monotonic_ns() - run['started_ns']) // 1_000_000)
        return jsonify(result)

    @route('/api/tasks/<task_id>/results',['GET'],endpoint='load_task_results')
    def current_results(s,data,task_id): return jsonify(summary(s,task_id,runtime['MAIN_PROGRAM_DIR']))

    @route('/api/execution/attention',['GET'])
    def attention(s,data):
        items=[]
        for batch, task in s.query(ExecutionBatch,Task).join(Task,Task.id==ExecutionBatch.task_id).filter(
                ExecutionBatch.phase.in_(['Waiting','Interrupted'])):
            item=batch.snapshots[batch.cursor]
            items.append(dict(id=task.id,name=task.name,case_name=item['name'],**batches.status(batch)))
        return jsonify(tasks=items)

    @route('/api/tasks/<task_id>/execution',['GET'])
    def current_execution(s,data,task_id):
        if not s.in_transaction():
            s.execute(text('BEGIN'))
        task=require(s,Task,task_id)
        require(s,ProjectPlan,task.plan_id)
        active=bool(task.execution_active)
        batch=s.get(ExecutionBatch,task_id) if active else None
        sessions=list(runtime['run_sessions'].items()) if active and not batch else []
        session_id=task.execution_worker_id if batch else next((sid for sid,run in sessions if run.get('task_id')==task_id and run.get('thread') and run['thread'].is_alive()),None)
        return jsonify(task_id=task.id,execution_active=active,execution_token=task.execution_token if active else None,session_id=session_id,
                       **batches.status(batch),
                       testcase_ids=json.loads(task.execution_selection or '[]'),stop_requested=bool(task.execution_stop_requested),
                       completed_testcase_ids=[c['id'] for c in batch.snapshots[:batch.cursor]] if batch else [run['testcase_id'] for _,run in sessions
                           if active and run.get('task_id')==task_id and run.get('execution_token')==task.execution_token
                           and run.get('closed') and run.get('testcase_id')])

    @route('/api/tasks/<task_id>/execution/safety',['GET','POST'])
    def safety_action(s,data,task_id):
        if request.method == 'GET' and not s.in_transaction():
            s.execute(text('BEGIN'))
        task=require(s,Task,task_id)
        actor = request.environ.get('REMOTE_USER')
        if request.method == 'GET':
            view = safety.describe(s, task, actor)
            if view and request.environ.get('bmca.desktop_login'):
                view.update(desktop_login=True, operator=actor)
            return jsonify(view)
        if request.origin and request.origin != request.host_url.rstrip('/'):
            raise StateError('Cross-origin safety action denied.',403)
        response, token = safety.act(s,task,data,runtime,actor)
        s.commit()
        if token: batches.dispatch(runtime,task_id,token)
        return jsonify(response)

    @route('/api/tasks/<task_id>/connection-hints',['GET'])
    def connection_hints(s,data,task_id):
        require(s,Task,task_id)
        path = Path(runtime['WORKSPACE_DIR']) / 'connection-hints.json'
        hints = json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {}
        response = jsonify(hints)
        response.headers['Cache-Control'] = 'no-store'
        return response

    @route('/api/tasks/<task_id>/settings',['GET','PUT','POST'])
    def current_task_settings(s,data,task_id):
        task=require(s,Task,task_id)
        if request.method=='GET': return jsonify(te.normalize(task.environment_config))
        settings=te.save(task,data,s); s.commit(); return jsonify(settings)

    @route('/api/tasks/<task_id>/dut-config',['GET','POST'])
    def task_dut_config(s, data, task_id):
        from dut_config import read_or_capture
        return jsonify(read_or_capture(s, task_id, request.method, request.args.get('capture'), data))

    @route('/api/tasks/<task_id>/execution/start',['POST'])
    def current_start(s,data,task_id):
        task=require(s,Task,task_id)
        batches.assert_idle(task)
        managed=data.get('managed') is True
        ids=data.get('selected_testcase_ids',data.get('testcase_ids'))
        if not isinstance(ids,list) or not ids or not all(isinstance(i,str) for i in ids):
            raise StateError('Select at least one existing Task testcase')
        snapshots=[]
        require_host=False
        for identity in ids:
            tc=require(s,TestCase,identity)
            if tc.plan_id!=task.plan_id: raise StateError('Test Case belongs to another Plan')
            if tc.script_kind!='single': raise StateError('Step-based Test Cases are retired. Import a single .py through the Repository.',410)
            import single_case
            definition=single_case.definition(runtime['MAIN_PROGRAM_DIR'],tc)
            settings=single_case.validate_settings(definition['metadata'],definition['settings'])
            require_host |= batches.needs_host(definition)
            if not managed and any(spec['recovery'] != 'read_only'
                                   for method in definition['metadata']['test_method']
                                   for spec in method.get('commands',{}).values()):
                raise StateError('Writes require a server-managed execution.',409)
            if managed: snapshots.append(batches.freeze(tc, definition, settings))
        try: te.configuration(task.environment_config,require_host=require_host)
        except ValueError as error: raise StateError(str(error))
        collisions=batches.conflicts(s,task)
        if collisions:
            return jsonify(error='Another Task is executing with the same resources.',conflicts=collisions),409
        token=start_execution(s,task_id,ids)
        if managed:
            s.add(ExecutionBatch(task_id=task_id,snapshots=snapshots))
        s.commit()
        if managed: batches.dispatch(runtime,task_id,token)
        return jsonify(status='ok',task_id=task_id,execution_token=token,managed=managed)

    @route('/api/tasks/<task_id>/execution/resume',['POST'])
    def resume_batch(s,data,task_id):
        task=require(s,Task,task_id)
        check_execution_token(task,data.get('execution_token'))
        collisions=batches.conflicts(s, task)
        if collisions: return jsonify(error='Resource conflict.',conflicts=collisions),409
        token=batches.resume(s,task,s.get(ExecutionBatch,task_id),data.get('action'),runtime['WORKSPACE_DIR'])
        s.commit()
        if token: batches.dispatch(runtime,task_id,token)
        return jsonify(status='ok')

    @route('/api/tasks/<task_id>/execution/result',['POST'])
    def current_result(s,data,task_id):
        save_result(s,task_id,data); s.commit(); return jsonify(status='ok')

    def terminal(s,task_id,data):
        check_execution_token(require(s,Task,task_id),data.get('execution_token'))
        finish_execution(s,task_id,data.get('execution_token')); s.commit(); return jsonify(status='ok')

    @route('/api/tasks/<task_id>/execution/finish',['POST'])
    def current_finish(s,data,task_id): return terminal(s,task_id,data)

    @route('/api/tasks/<task_id>/testcases/<tc_id>/execution/stop',['POST'])
    def current_case_stop(s,data,task_id,tc_id):
        task,row,tc=live_task_case(s,task_id,tc_id)
        check_execution_token(task,data.get('execution_token'))
        session_id=data.get('session_id')
        run=runtime['run_sessions'].get(session_id)
        # Bind the request to this worker; a late click must never stop the next case.
        if (not session_id or task.execution_worker_id!=session_id or not run
                or run.get('task_id')!=task_id or run.get('testcase_id')!=tc_id
                or run.get('execution_token')!=task.execution_token
                or run.get('closed') or row.status!='Running'):
            raise StateError('This Test Case is no longer running',409)
        if task.execution_stop_requested:
            raise StateError('The entire Task is already stopping',409)
        if run.get('managed'):
            raise StateError('Use Task Stop for managed execution.',409)
        run['stop_scope']='case'
        request_worker_stop(run)
        s.commit()
        return jsonify(status='stopping',scope='case',testcase_id=tc_id)

    @route('/api/tasks/<task_id>/execution/stop',['POST'])
    def current_stop(s,data,task_id):
        task=require(s,Task,task_id)
        check_execution_token(task,data.get('execution_token'))
        task.execution_stop_requested=True
        active=[r for r in list(runtime['run_sessions'].values()) if r.get('task_id')==task_id and r.get('thread') and r['thread'].is_alive()]
        for run in active:
            request_worker_stop(run)
        if task.execution_worker_id:
            s.commit(); return jsonify(status='stopping')
        batch=s.get(ExecutionBatch,task_id)
        if batch and batch.phase=='Cleanup':
            s.commit()
            return jsonify(status='stopping')
        if batch and safety.prepare(s,task,batch,runtime['WORKSPACE_DIR']):
            token = safety.rotate(s,task) if batch.phase == 'Cleanup' else None
            s.commit()
            if token: batches.dispatch(runtime,task_id,token)
            return jsonify(status='stopping')
        if batch and batch.phase=='Interrupted' and batch.cursor < len(batch.snapshots):
            row=s.query(TaskTestCase).filter_by(task_id=task_id,testcase_id=batch.snapshots[batch.cursor]['id']).one()
            row.log_text=batches.log_text(batch,runtime['WORKSPACE_DIR'])
        return terminal(s,task_id,data)

    @route('/api/results/save',['POST'],endpoint='save_results')
    def current_save(s,data):
        task_id=data.get('task_id'); require(s,Task,task_id)
        for case in data.get('testcases',[]): save_result(s,task_id,dict(case,execution_token=data.get('execution_token')))
        s.commit(); return jsonify(status='ok')

    @route('/api/task_tc/annotate',['POST'],endpoint='annotate_task_tc')
    def current_annotate(s,data):
        task=require(s,Task,data.get('task_id'))
        row=s.query(TaskTestCase).filter_by(task_id=task.id,testcase_id=data.get('testcase_id')).first()
        if row is None: raise StateError('Task testcase not found',404)
        if 'status' in data: save_result(s,task.id,data)
        if 'bug_id' in data: row.bug_id=data['bug_id']
        s.commit(); return jsonify(status='ok')

    @route('/api/delete_tc',['POST'],endpoint='delete_tc')
    def current_legacy_delete(s,data):
        plan_id=data.get('plan_id'); unlocked(s,plan_id); rows=[]
        for item in data.get('tcs',[]):
            tc=s.get(TestCase,item['id']) if item.get('id') else s.query(TestCase).filter_by(plan_id=plan_id,normalized_name=str(item.get('testcase','')).strip().casefold(),note_key=str(item.get('case_note','')).strip().casefold()).first()
            if tc is None: raise StateError('Testcase not found',404)
            if tc.plan_id!=plan_id: raise StateError('Testcase belongs to another Plan')
            rows.append(tc)
        if not rows: raise StateError('Select at least one testcase')
        return jsonify(status='ok',impact=delete_content(s,runtime['MAIN_PROGRAM_DIR'],data,testcases=rows))

    @route('/api/projects',['POST'],endpoint='save_projects')
    def current_bulk_projects(s,data):
        for project in data.get('projects',[]):
            for plan_data in project.get('plans',[]):
                plan=s.get(ProjectPlan,plan_data.get('id'))
                if plan is None:
                    from models import Project
                    owner=require(s,Project,project.get('id'))
                    plan=ProjectPlan(id=plan_data.get('id') or str(uuid.uuid4()),project_id=owner.id,name=validate_plan_name(s,owner.id,plan_data.get('name','Plan')))
                    plan_history.watch(s,plan.id,'Create Plan')
                    s.add(plan); s.flush()
                else:
                    plan_history.watch(s,plan.id,'Update Plan')
                unlocked(s,plan.id)
                for name in plan_data.get('custom_subfolders',[]): resolve_folder(s,plan.id,{'folder_path':'Custom/'+name})
                if project.get('id') and plan.project_id!=project['id']: raise StateError('Plan belongs to another Project')
                for item in plan_data.get('testcases',[]):
                    tc=require(s,TestCase,item.get('id'))
                    if tc.plan_id!=plan.id: raise StateError('Testcase belongs to another Plan')
                    if 'selected' in item: tc.selected=bool(item['selected'])
                    if item.get('folder_id'): assign_folder(s,tc,resolve_folder(s,plan.id,item))
                    elif 'custom_subfolder' in item and item.get('custom_subfolder'): assign_folder(s,tc,resolve_folder(s,plan.id,{'folder_path':'Custom/'+item['custom_subfolder']}))
                for item in plan_data.get('tasks',[]):
                    task=s.get(Task,item.get('id'))
                    if task is None:
                        raise StateError('Create Tasks through /api/tasks to generate their names.')
                    if task.plan_id!=plan.id: raise StateError('Task belongs to another Plan')
                    if 'testcases' in item: replace_scope(s,task.id,item['testcases'])
                    import task_management
                    if 'name' in item: task_management.immutable_name(task,item['name'])
                    if 'setup' in item:
                        if isinstance(item['setup'],dict) and {'actual_start_date','actual_end_date','idesign','fw_package'} & item['setup'].keys():
                            task_management.manage(s,task.id,{k:v for k,v in item.items() if k != 'environment_config'})
                        else:
                            updated=task_management.merge_setup(task.task_metadata,item['setup'])
                            task_management.guard_deleted(s,task,updated)
                            task.task_metadata=json.dumps(updated)
                    if 'environment_config' in item: te.save(task,item['environment_config'],s)
        s.commit(); return jsonify(status='ok')
