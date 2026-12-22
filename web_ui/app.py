"""
Redfish Test Manager - Flask Backend
=====================================
橋接 Web UI 與現有 Redfish 自動化框架的 API 伺服器。
Runs independent single-file Plan Test Cases through Task scope.
"""

from pathlib import Path
import sys
import os
import json
import queue
import threading
import time
import datetime
import yaml

import uuid
from sqlalchemy import create_engine, event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker
from models import Base, TestCase, PlanSubfolder, Task, TaskTestCase, Project, ProjectPlan, Category, PlanningTask
import sqlite3
import plan_state as ps
from models import ExecutionBatch
import execution_batch as batches
import execution_safety as safety
import cleanup_log
import plan_history
import case_history as ch
import single_case as sc
from taipei_time import TAIPEI, format_timestamp
from case_log import CaseLog, PrintLogWriter, open_log_files


def _normalized_tc_name_for_schema(value):
    return (value or "").strip().casefold()


import subprocess
from flask import Flask, jsonify, request, Response, send_from_directory, send_file
from flask_cors import CORS

# ── 路徑設定：讓 Flask 可以 import main_program 下的模組 ──────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MAIN_PROGRAM_DIR = os.environ.get("BMC_MAIN_PROGRAM_DIR", os.path.join(BASE_DIR, "..", "main_program"))
sys.path.insert(0, MAIN_PROGRAM_DIR)

try:
    from console_helper import ConsoleClient
except ModuleNotFoundError:
    from main_program.console_helper import ConsoleClient

class TestInterrupted(Exception):
    """Custom exception raised when test run is stopped or interrupted by the user."""
    pass

# 確保 workspace 存在
WORKSPACE_DIR = os.environ.get(
    "BMC_WEB_UI_WORKSPACE_DIR",
    os.path.join(BASE_DIR, "workspace"),
)
os.makedirs(WORKSPACE_DIR, exist_ok=True)
PROJECTS_FILE = os.path.join(WORKSPACE_DIR, "projects.json")

# Initialize SQLAlchemy
DB_PATH = os.path.join(WORKSPACE_DIR, "testcase_meta.db")

# Schema maintenance for the current Task database.
try:
    database_is_fresh = not os.path.exists(DB_PATH) or os.path.getsize(DB_PATH) == 0
    if database_is_fresh:
        bootstrap_engine = create_engine(
            f"sqlite:///{DB_PATH}",
            connect_args={"check_same_thread": False},
        )
        Base.metadata.create_all(bootstrap_engine)
        bootstrap_engine.dispose()

    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys=OFF")
        conn.execute("BEGIN IMMEDIATE")
        sc.migrate_modified_at(conn, MAIN_PROGRAM_DIR)
        cursor = conn.cursor()

        try: cursor.execute("ALTER TABLE testcases ADD COLUMN selected TEXT DEFAULT '1'")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE testcases ADD COLUMN position INTEGER DEFAULT 0")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE testcases ADD COLUMN normalized_name TEXT")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE testcases ADD COLUMN modified_at TEXT")
        except sqlite3.OperationalError: pass
        cursor.execute("DROP INDEX IF EXISTS uq_testcases_plan_normalized_name")
        columns = {r[1] for r in cursor.execute("PRAGMA table_info(testcases)")}
        if 'case_note' not in columns:
            cursor.execute("ALTER TABLE testcases ADD COLUMN case_note TEXT NOT NULL DEFAULT ''")
            cursor.execute("ALTER TABLE testcases ADD COLUMN note_key TEXT NOT NULL DEFAULT ''")
            cursor.execute("DROP INDEX IF EXISTS uq_testcases_plan_name_version")
        rows = cursor.execute(
            "SELECT system_id, plan_id, display_name, modified_at, note_key FROM testcases ORDER BY rowid"
        ).fetchall()
        seen_normalized_names = set()
        for system_id, existing_plan_id, display_name, modified_at, note_key in rows:
            normalized_name = _normalized_tc_name_for_schema(display_name)
            unique_key = (existing_plan_id, normalized_name, note_key, modified_at or "")
            if unique_key in seen_normalized_names:
                normalized_name = f"{normalized_name}::legacy::{system_id}"
            seen_normalized_names.add(unique_key)
            cursor.execute(
                "UPDATE testcases SET normalized_name = ? WHERE system_id = ?",
                (normalized_name, system_id),
            )
        try: cursor.execute("ALTER TABLE project_plans ADD COLUMN category_order TEXT")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE plan_subfolders ADD COLUMN position INTEGER DEFAULT 0")
        except sqlite3.OperationalError: pass
        
        try: cursor.execute("ALTER TABLE tasks ADD COLUMN environment_config TEXT")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE tasks ADD COLUMN task_metadata TEXT")
        except sqlite3.OperationalError: pass
        
        try: cursor.execute("ALTER TABLE task_testcases ADD COLUMN status TEXT DEFAULT 'tbd'")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE task_testcases ADD COLUMN bug_id TEXT")
        except sqlite3.OperationalError: pass
        try: cursor.execute("ALTER TABLE task_testcases ADD COLUMN executed_at TEXT")
        except sqlite3.OperationalError: pass
        try:
            cursor.execute("UPDATE task_testcases SET status = 'tbd' WHERE status = 'pending' OR status = 'tdb' OR status IS NULL OR status = ''")
            cursor.execute("UPDATE task_testcases SET status = 'passed' WHERE status = 'pass'")
            cursor.execute("UPDATE task_testcases SET status = 'failed' WHERE status = 'fail'")
        except Exception: pass
        
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS plan_subfolders (
                id TEXT PRIMARY KEY,
                project TEXT NOT NULL,
                plan_id TEXT NOT NULL,
                subfolder_name TEXT NOT NULL
            )
        ''')
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                plan_id TEXT NOT NULL,
                name TEXT NOT NULL,
                environment_config TEXT,
                task_metadata TEXT
            )
        ''')
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS task_testcases (
                id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL,
                testcase_id TEXT NOT NULL,
                position TEXT DEFAULT '0',
                selected TEXT DEFAULT '1',
                subfolder_id TEXT,
                status TEXT DEFAULT 'tbd',
                bug_id TEXT,
                executed_at TEXT
            )
        ''')
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS projects (
                name TEXT PRIMARY KEY
            )
        ''')
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS project_plans (
                id TEXT PRIMARY KEY,
                project TEXT NOT NULL,
                name TEXT NOT NULL
            )
        ''')
        # Seed projects/project_plans from existing testcases data
        # Legacy seed runs only when the old schema still exists.
        cursor.execute("PRAGMA table_info(projects)")
        proj_cols = {row[1] for row in cursor.fetchall()}
        cursor.execute("PRAGMA table_info(project_plans)")
        pp_cols = {row[1] for row in cursor.fetchall()}
        cursor.execute("PRAGMA table_info(testcases)")
        tc_cols = {row[1] for row in cursor.fetchall()}
        v9_schema = 'id' in proj_cols and 'project_id' in pp_cols
        legacy_seed_schema = {'project', 'plan_id'}.issubset(tc_cols) and 'project' in pp_cols and 'name' in proj_cols

        if not v9_schema and legacy_seed_schema:
            # Legacy seed logic for pre-V9 databases.
            cursor.execute("SELECT DISTINCT project FROM testcases")
            for (proj_name,) in cursor.fetchall():
                cursor.execute("INSERT OR IGNORE INTO projects (name) VALUES (?)", (proj_name,))
            cursor.execute("SELECT DISTINCT project, plan_id FROM testcases")
            for (proj_name, plan_id) in cursor.fetchall():
                cursor.execute("INSERT OR IGNORE INTO project_plans (id, project, name) VALUES (?, ?, ?)",
                               (plan_id, proj_name, plan_id))
        # V9 databases use UUID relationships and skip legacy seeding.

        conn.commit()
except Exception as e:
    raise RuntimeError(f"Migration failed: {e}") from e

engine = create_engine(f'sqlite:///{DB_PATH}', connect_args={"check_same_thread": False})

# V9: 啟用 SQLite 外鍵約束（每次連線時執行 PRAGMA foreign_keys=ON）
@event.listens_for(Engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()

DbSession = sessionmaker(bind=engine)

# V9: 確保新 Schema 的欄位存在（冪等，安全可重複執行）
try:
    Base.metadata.create_all(engine)
    ch.bootstrap(engine)
except Exception as _e:
    raise

ps.migrate_current_state(engine, os.path.join(WORKSPACE_DIR, "migration-current-state.log"))
cleanup_log.recover(DbSession, WORKSPACE_DIR)

RESULTS_DIR = os.path.join(WORKSPACE_DIR, "results")
os.makedirs(RESULTS_DIR, exist_ok=True)

app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app, resources={r"/(?!api/operator/|api/tasks/[^/]+/execution/safety$).*": {}})

@app.after_request
def add_header(r):
    r.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    r.headers["Pragma"] = "no-cache"
    r.headers["Expires"] = "0"
    return r

# ── 全域執行狀態管理 ─────────────────────────────────────────────────────────
run_sessions = {}  # session_id -> { "queue": Queue, "status": str, "thread": Thread }


# ── 身分：API 透明代理 (輕量版 LoggingRedfishClient) ───────────────────
import task_environment as te
import task_management as tm
import schedule_calendar as calendar
from case_client import WebLoggingRedfishClient
from case_process import run_case_worker

# API 1: 掃描積木庫，回傳所有可用 Step 的 Metadata
# ============================================================================



# ============================================================================
# API 2: 載入所有的預設 TestCases (__testcase__.py)
# ============================================================================
@app.route('/api/testcases', methods=['GET'])
def get_testcases():
    with DbSession() as s:
        return jsonify([tc.to_dict() for tc in s.query(TestCase).order_by(TestCase.position)])
















@app.route('/api/plans/<plan_id>/testcases/<tc_id>/preview', methods=['GET'])
def get_testcase_preview(plan_id, tc_id):
    with DbSession() as s:
        tc = s.get(TestCase, tc_id)
        if not tc or tc.plan_id != plan_id: return jsonify(error='Test Case not found'), 404
        if tc.script_kind != 'single': return jsonify(error='Step-based Test Cases are retired. Import a single .py into the Repository.'), 410
        return jsonify(sc.definition(MAIN_PROGRAM_DIR, tc))



def _resolve_selected(val):
    """V9 相容層：統一將 selected 欄位值轉為 Python bool。"""
    if isinstance(val, bool):
        return val
    if isinstance(val, int):
        return val == 1
    return str(val) == '1'


def _json_loads_object(raw):
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _json_loads_list(raw):
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


@app.route('/api/projects', methods=['GET'])
def get_projects():
    with DbSession() as s:
        projects = []
        for project in s.query(Project).order_by(Project.name):
            plans = []
            for plan in project.plans:
                cases = [dict(tc.to_dict(), automation=sc.automation_for_case(MAIN_PROGRAM_DIR,tc), **sc.parameter_state_for_case(MAIN_PROGRAM_DIR,tc), **sc.source_dates_for_case(MAIN_PROGRAM_DIR,tc)) for tc in ps.co.plan_rows(s,plan.id,plan.testcases)]
                tasks = [ps.summary(s, task.id, MAIN_PROGRAM_DIR, include_evidence=False) for task in plan.tasks if not tm.is_deleted(task)]
                for task in tasks:
                    for case in task['testcases']:
                        case.pop('log_text', None); case.pop('api_log_text', None)
                plans.append(dict(id=plan.id, name=plan.name, sku_id=tm.plan_sku(s, plan), testcases=cases, tasks=tasks,
                    tree_order=ps.co.tree_orders(s,'plan:'+plan.id),
                    folders=[f.to_dict() for f in s.query(ps.PlanFolder).filter_by(plan_id=plan.id).order_by(ps.PlanFolder.position)],
                    locked=any(task['execution_active'] for task in tasks)))
            projects.append(dict(id=project.id, name=project.name, plans=plans, skus=tm.skus_for(s, project),
                                 planning_task_count=s.query(PlanningTask).filter_by(project_id=project.id).count()))
        response=jsonify(projects=projects)
        response.headers['X-BMCAgent-Execution']='managed'
        return response


# The frontend save_projects API is a legacy from when projects.json was the source of truth.
# Now DB is the source of truth, so save_projects can just return OK or update selection state if needed.
# ============================================================================
# V9 新增：create_plan API（前端 newPlan() 呼叫此端點取得 UUID plan_id）
# ============================================================================
@app.route("/api/create_plan", methods=["POST"])
def create_plan():
    data = request.json
    project_name = data.get("project", "").strip()
    plan_name = data.get("plan_name", "").strip()
    if not project_name or not plan_name:
        return jsonify({"error": "Missing project or plan_name"}), 400
    session = ps.request_session(DbSession)
    try:
        proj = session.query(Project).filter_by(name=project_name).first()
        if not proj:
            return jsonify({"error": f"Project '{project_name}' not found"}), 404
        plan_name = ps.validate_plan_name(session, proj.id, plan_name)
        new_plan_id = str(uuid.uuid4())
        new_plan = ProjectPlan(
            id=new_plan_id,
            project_id=proj.id,
            name=plan_name,
            folders_migrated=True
        )
        plan_history.watch(session, new_plan_id, 'Create Plan')
        session.add(new_plan)
        session.flush()
        tm.bind_plan_sku(session, new_plan, data.get("sku_id"))
        paths = list(data.get("folder_paths", []))
        for path in paths: ps.resolve_folder(session, new_plan_id, {"folder_path": path})
        session.commit()
        return jsonify({"status": "ok", "plan_id": new_plan_id, "plan_name": plan_name})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()



@app.route("/api/delete_project", methods=["POST"])
def delete_project():
    data = request.json
    project_name = data.get("project")
    if not project_name:
        return jsonify({"error": "Missing project"}), 400
    session = ps.request_session(DbSession)
    try:
        proj = session.query(Project).filter_by(name=project_name).first()
        if proj:
            session.delete(proj)
            session.commit()
        return jsonify({"status": "ok"})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()

@app.route("/api/create_project", methods=["POST"])
def create_project():
    data = request.json
    project_name = data.get("project", "").strip()
    if not project_name:
        return jsonify({"error": "Missing project name"}), 400
    session = ps.request_session(DbSession)
    try:
        existing = session.query(Project).filter_by(name=project_name).first()
        if existing:
            return jsonify({"status": "ok", "note": "already exists"})
        session.add(Project(name=project_name))
        session.commit()
        return jsonify({"status": "ok"})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()

@app.route("/api/rename_project", methods=["POST"])
def rename_project():
    data = request.json
    old_name = data.get("old_name")
    new_name = data.get("new_name")
    
    if not old_name or not new_name:
        return jsonify({"error": "Missing old_name or new_name"}), 400
        
    session = ps.request_session(DbSession)
    try:
        proj = session.query(Project).filter_by(name=old_name).first()
        if not proj:
            return jsonify({"error": f"Project '{old_name}' not found"}), 404
            
        proj.name = new_name
        session.commit()
        return jsonify({"status": "ok", "project_id": proj.id, "new_name": new_name})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()


@app.route("/api/rename_plan", methods=["POST"])
def rename_plan():
    data = request.json
    project_name = data.get("project")
    old_plan_name = data.get("old_name")
    new_plan_name = data.get("new_name")
    
    if not project_name or not old_plan_name or not new_plan_name:
        return jsonify({"error": "Missing project, old_name, or new_name"}), 400
        
    session = ps.request_session(DbSession)
    try:
        proj = session.query(Project).filter_by(name=project_name).first()
        if not proj:
            return jsonify({"error": f"Project '{project_name}' not found"}), 404
            
        plan = session.query(ProjectPlan).filter_by(project_id=proj.id, name=old_plan_name).first()
        if not plan:
            return jsonify({"error": f"Plan '{old_plan_name}' not found in project '{project_name}'"}), 404
            
        plan_history.watch(session, plan.id, 'Rename Plan')
        plan.name = ps.validate_plan_name(session, proj.id, new_plan_name, plan.id)
        session.commit()
        return jsonify({"status": "ok", "plan_id": plan.id, "new_name": plan.name})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()

# ============================================================================
# V11 新增：增量更新 (PATCH / POST / DELETE) APIs 支援
# ============================================================================



@app.route("/api/plans/<plan_id>/testcases", methods=["PATCH"])
def patch_plan_testcases(plan_id):
    data = request.json
    session = ps.request_session(DbSession)
    try:
        tcs = session.query(TestCase).filter_by(plan_id=plan_id).all()
        if "selected" in data:
            val = bool(data["selected"])
            for tc in tcs:
                tc.selected = val
        session.commit()
        return jsonify({"status": "ok"})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()






@app.route("/api/tasks/<task_id>/testcases", methods=["PATCH"])
def patch_task_testcases(task_id):
    data = request.json
    session = ps.request_session(DbSession)
    try:
        task_tcs = session.query(TaskTestCase).filter_by(task_id=task_id).all()
        if "selected" in data:
            val = bool(data["selected"])
            for task_tc in task_tcs:
                task_tc.selected = val
        session.commit()
        return jsonify({"status": "ok"})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()


@app.route('/api/schedule/calendar', methods=['GET'])
def schedule_calendar_range():
    with DbSession() as session:
        try:
            return jsonify(calendar.range_info(request.args.get('start'), request.args.get('end'), calendar.overrides(session)))
        except ps.StateError as exc:
            return jsonify(error=str(exc)), exc.code


@app.route('/api/schedule/calendar/<day>', methods=['PATCH'])
def schedule_calendar_day(day):
    session = ps.request_session(DbSession)
    try:
        result = calendar.set_day(session, day, request.get_json(silent=True))
        session.commit()
        return jsonify(result)
    except Exception as exc:
        session.rollback()
        return jsonify(error=str(exc)), getattr(exc, 'code', 500)
    finally:
        session.close()


@app.route("/api/tasks", methods=["GET", "POST"])
def create_task():
    if request.method == 'GET':
        session = DbSession()
        try: return jsonify(tasks=tm.task_list(session, request.args.get('status')))
        finally: session.close()
    session = ps.request_session(DbSession)
    try:
        result = tm.create(session, request.get_json(silent=True) or {})
        session.commit()
        return jsonify(result)
    except Exception as exc:
        session.rollback()
        return jsonify(error=str(exc)), getattr(exc, 'code', 500)
    finally:
        session.close()


@app.route('/api/tasks/<task_id>/history', methods=['GET'])
def task_schedule_history(task_id):
    with DbSession() as session:
        try:
            return jsonify(history=tm.history_list(session, task_id))
        except ps.StateError as exc:
            return jsonify(error=str(exc)), exc.code


@app.route('/api/tasks/<task_id>/schedule', methods=['PATCH'])
def update_task_schedule(task_id):
    session = ps.request_session(DbSession)
    try:
        result = tm.reschedule(session, task_id, request.get_json(silent=True))
        session.commit()
        return jsonify(result)
    except Exception as exc:
        session.rollback()
        code = getattr(exc, 'code', 500)
        return jsonify(error=str(exc)), code if isinstance(code, int) else 500
    finally:
        session.close()


@app.route("/api/tasks/<task_id>", methods=["PATCH"])
def handle_task(task_id, entity_label="Task"):
    session = ps.request_session(DbSession)
    try:
        tm.manage(session, task_id, request.get_json(silent=True) or {})
        session.commit()
        return jsonify(status='ok')
    except Exception as exc:
        session.rollback()
        code = getattr(exc, 'code', 500)
        return jsonify(error=str(exc)), code if isinstance(code, int) else 500
    finally:
        session.close()


@app.route('/api/tasks/<task_id>/testcases/<case_id>/report-preview', methods=['GET'])
def preview_case_report(task_id, case_id):
    from report_html import generate_case_preview
    try:
        with DbSession() as session:
            db_path = session.get_bind().url.database
        response = jsonify(html=generate_case_preview(db_path, task_id, case_id))
        response.headers['Cache-Control'] = 'no-store'
        return response
    except ps.StateError as exc:
        return jsonify(error=str(exc)), exc.code


@app.route('/api/projects/<project_id>/reports', methods=['POST'])
@app.route('/api/projects/<project_id>/reports/logs', methods=['POST'])
def generate_selected_reports(project_id):
    from flask import send_file
    from io import BytesIO
    from report_exports import generate_selection, generate_log_archive
    try:
        with DbSession() as session:
            db_path = session.get_bind().url.database
        logs = request.path.endswith('/reports/logs')
        output_format = request.args.get('format', 'html')
        if output_format != 'html':
            raise ps.StateError('Only HTML reports are supported.')
        if logs:
            content, filename = generate_log_archive(db_path, project_id, request.get_json(silent=True))
        else:
            content, filename = generate_selection(db_path, project_id, request.get_json(silent=True))
        return send_file(BytesIO(content), mimetype='application/zip', as_attachment=True, download_name=filename)
    except Exception as exc:
        code = getattr(exc, 'code', 500)
        return jsonify(error=str(exc)), code if isinstance(code, int) and 400 <= code < 600 else 500


@app.route("/api/tasks/<task_id>/report", methods=["GET"])
def download_task_report(task_id):
    try:
        from io import BytesIO
        from report_exports import generate_selection
        if request.args.get('format', 'html') != 'html':
            raise ps.StateError('Only HTML reports are supported.')
        with DbSession() as session:
            task = session.get(Task, task_id)
            if task is None:
                raise ps.StateError('Task not found.', 404)
            project_id = session.get(ProjectPlan, task.plan_id).project_id
            db_path = session.get_bind().url.database
        content, _ = generate_selection(db_path, project_id, {'task_ids': [task_id]})
        return send_file(BytesIO(content), mimetype='application/zip', as_attachment=True,
                         download_name=f'BMC_Test_Report_{task_id}.zip')
    except Exception as e:
        return jsonify({"error": str(e)}), getattr(e, "code", 500)








@app.route("/api/tasks/<task_id>/testcases/reorder", methods=["POST"])
def reorder_task_testcases(task_id):
    data = request.json
    order = data.get("order", [])
    session = ps.request_session(DbSession)
    try:
        for idx, tc_id in enumerate(order):
            task_tc = session.query(TaskTestCase).filter_by(task_id=task_id, testcase_id=tc_id).first()
            if task_tc:
                task_tc.position = idx
        session.commit()
        return jsonify({"status": "ok"})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()




@app.route("/api/plans/<plan_id>", methods=["PATCH"])
@app.route("/api/plans/<plan_id>/settings", methods=["PATCH"])
def patch_plan(plan_id):
    data = request.json
    session = ps.request_session(DbSession)
    try:
        plan = session.query(ProjectPlan).filter_by(id=plan_id).first()
        if not plan:
            return jsonify({"error": "Plan not found"}), 404
            
        original = tm.plan_sku(session, plan)
        if data.get("expected_sku_id", original) != original:
            raise ps.StateError("The Plan SKU has changed. Reload before editing.", 409)
        if "sku_id" in data and data["sku_id"] != original:
            tm.bind_plan_sku(session, plan, data["sku_id"])
        if "name" in data:
            plan.name = ps.validate_plan_name(session, plan.project_id, data["name"], plan.id)

        if "category_order" in data:
            category_order = data["category_order"]
            if not isinstance(category_order, list):
                return jsonify({"error": "category_order must be a list"}), 400
            plan.category_order = json.dumps(
                [str(name).strip() for name in category_order if str(name).strip()],
                ensure_ascii=False
            )
            
        if "custom_subfolders" in data:
            subfolders_received = data["custom_subfolders"]
            current_subs = session.query(PlanSubfolder).filter_by(plan_id=plan_id).all()
            existing_sub_map = {s.subfolder_name: s.id for s in current_subs}
            
            for s in current_subs:
                if s.subfolder_name not in subfolders_received:
                    session.delete(s)
            
            for idx, s_name in enumerate(subfolders_received):
                folder = next((s for s in current_subs if s.subfolder_name == s_name), None)
                if folder is None:
                    folder = PlanSubfolder(plan_id=plan_id, subfolder_name=s_name)
                    session.add(folder)
                folder.position = idx
                    
        session.commit()
        return jsonify({"status": "ok"})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), getattr(e, "code", 500)
    finally:
        session.close()


# ============================================================================
# API CRUD
# ============================================================================
def _normalized_tc_name(value):
    return _normalized_tc_name_for_schema(value)


def _find_normalized_name_duplicate(session, plan_id, display_name):
    wanted = _normalized_tc_name(display_name)
    return session.query(TestCase).filter_by(
        plan_id=plan_id, normalized_name=wanted
    ).first()








_testcase_name_write_lock = threading.RLock()




@app.route('/api/import_tc', methods=['POST'])
def import_tc():
    data = request.get_json(silent=True) or {}
    s = ps.request_session(DbSession)
    path = None
    try:
        plan = ps.require(s, ProjectPlan, data.get('plan_id'))
        ps.unlocked(s, plan.id)
        if not data.get('system_id'):
            raise ps.StateError('Import from Test Case Repository or another Plan', 410)
        original = ps.require(s, TestCase, data['system_id'])
        if original.plan_id == plan.id: raise ps.StateError('Choose another Plan as the source')
        if original.script_kind != 'single': raise ps.StateError('Step-based import is retired', 410)
        definition = sc.definition(MAIN_PROGRAM_DIR, original)
        source, version, settings = definition['source'], original.modified_at, definition['settings']
        repository_id = original.repository_id
        origin_plan = ps.require(s, ProjectPlan, original.plan_id)
        s.info['plan_import_origin'] = dict(type='plan', id=origin_plan.id, name=origin_plan.name)
        meta = sc.metadata(source)
        settings = sc.validate_settings(meta, settings)
        requested_name = data.get('tc_name')
        name = original.display_name if requested_name in (None, '', original.configured_name) else str(requested_name).strip()
        if not name: raise ps.StateError('Test Case name is required')
        if s.query(TestCase).filter_by(plan_id=plan.id, normalized_name=name.casefold(),note_key=original.note_key).first():
            raise ps.StateError('A Test Case with this name already exists in the Plan', 409)
        folder = ps.resolve_folder(s, plan.id, data)
        identity = str(uuid.uuid4())
        tc = TestCase(system_id=identity, display_name=name, case_note=original.case_note, plan_id=plan.id,
            script_kind='single', script_path=f'testcase_database.scripts.{identity}',
            modified_at=version, repository_id=repository_id, settings_json=json.dumps(settings))
        s.add(tc); s.flush(); ps.assign_folder(s, tc, folder)
        path = sc.script_file(MAIN_PROGRAM_DIR, tc)
        path.parent.mkdir(parents=True, exist_ok=False); path.write_bytes(source.encode('utf-8'))
        s.commit()
        return jsonify(tc.to_dict()), 201
    except Exception as error:
        s.rollback()
        if path:
            path.unlink(missing_ok=True); path.parent.rmdir()
        return jsonify(error=str(error)), getattr(error, 'code', 500)
    finally: s.close()








# ============================================================================
# API: 接收人工驗證輸入（Pass / Fail 或任意文字）
# 前端按下 PASS/FAIL 或提交文字輸入框後呼叫此 endpoint。
# 將值放入對應 session 的 input_queue，解除後端 input_queue.get() 的阻塞。
# ============================================================================
@app.route("/api/input", methods=["POST"])
def handle_input():
    data = request.json
    session_id = data.get("session_id")
    value = data.get("value", "")
    if session_id and session_id in run_sessions:
        run=run_sessions[session_id]
        if run.get('managed'):
            with DbSession() as s:
                ps.begin_write(s)
                task=s.get(Task,run['task_id'])
                batch=s.get(ExecutionBatch,run['task_id'])
                if (not task or task.execution_worker_id!=session_id or task.execution_stop_requested
                        or not batch or not batch.prompt_id or batch.prompt_id!=data.get('prompt_id')):
                    return jsonify(error='This request is no longer waiting for input.'),409
                batch.phase='Running'
                batch.prompt=batch.prompt_id=None
                s.commit()
        elif run.get('input_prompt') is None:
            return jsonify(error='This execution is not waiting for input.'), 409
        run_sessions[session_id]['input_prompt'] = None
        run_sessions[session_id]["input_queue"].put(value)
        return jsonify({"status": "ok"})
    return jsonify({"error": "session not found"}), 404

# ============================================================================
# API 4.9: 取得活動中的測試執行緒與專案鎖定名單
# ============================================================================
locked_project_ids = set()

@app.route("/api/run/active", methods=["GET"])
def get_active_runs():
    active_runs = []
    for sid, info in list(run_sessions.items()):
        t = info.get("thread")
        if t and t.is_alive():
            active_runs.append({
                "session_id": sid,
                "project_id": info.get("project_id"),
                "status": info.get("status"),
                "tc_name": info.get("tc_name"),
            })
    return jsonify({
        "active_runs": active_runs,
        "locked_project_ids": list(locked_project_ids)
    })


# ============================================================================
# API 5: 執行測試（接收步驟清單，啟動背景執行緒）
# ============================================================================
@app.route("/api/run", methods=["POST"])
def run_testcase():
    return launch_case(request.json)


def launch_case(data, managed=False):
    session_id = data.get("session_id") or f"run_{uuid.uuid4()}"
    if session_id in run_sessions:
        return jsonify(error="Execution session ID has already been used"), 409
    tc_name = data.get("tc_name", "Custom_TestCase")
    project_id = data.get("project_id")
    task_id = data.get("task_id")
    testcase_id = data.get("testcase_id") or data.get("tc_id")
    execution_token = data.get("execution_token")
    single_execution = False
    case_settings = {}
    case_revision = None
    case_modified_at = None
    if not task_id: return jsonify(error='Run Test Cases from a Task. Step execution is retired.'), 400
    if task_id:
        session = ps.request_session(DbSession)
        try:
            ps.begin_write(session)
            task = ps.require(session, Task, task_id)
            batch = session.get(ExecutionBatch,task_id)
            if managed != bool(batch):
                raise ps.StateError('This Task is managed by the server.',409)
            task_log_name = task.name
            membership = session.query(TaskTestCase).filter_by(task_id=task_id, testcase_id=testcase_id).first()
            if membership is None: raise ps.StateError("Execution cannot add Task scope")
            ps.check_execution_token(task, execution_token)
            if testcase_id not in json.loads(task.execution_selection or "[]"): raise ps.StateError("Testcase is not selected")
            if task.execution_worker_id: raise ps.StateError("A Task execution worker is already active", 409)
            if task.execution_stop_requested: raise ps.StateError("Task execution is stopping", 409)
            lock = safety.owner(session,task)
            safety.require(lock.resources == safety.resources(task) and not lock.orphan and not lock.pending_result,
                           'Check locked resources before starting a worker.')
            if membership.status == "Running": raise ps.StateError("Testcase is already running", 409)
            tc = ps.require(session, TestCase, testcase_id)
            if tc.plan_id != task.plan_id: raise ps.StateError('Test Case belongs to another Plan')
            case_revision = tc.settings_revision or 0
            case_modified_at = tc.modified_at
            if managed:
                definition = batch.snapshots[batch.cursor]
                if definition['id']!=testcase_id or batch.phase!='Running':
                    raise ps.StateError('Task cursor changed.',409)
                case_settings, case_revision = definition['settings'], definition['revision']
                case_modified_at,case_module = definition['modified_at'],definition['module']
                tc_name, single_execution = definition['name'],True
                history = batches.events(session,batch,testcase_id)
                prior_log = batches.log_text(batch,WORKSPACE_DIR)
                recovery = batch.recovery
                case_scope = f"{definition['scope']}.{batch.attempt}" if 'scope' in definition else None
                prior_duration = membership.duration_ms or 0
            elif tc.script_kind == 'single':
                definition = sc.definition(MAIN_PROGRAM_DIR, tc)
                case_settings = sc.validate_settings(definition['metadata'], definition['settings'])
                case_module = tc.script_path + '.case'
                single_execution = True
                case_revision = tc.settings_revision or 0
                case_modified_at = tc.modified_at
                tc_name = tc.configured_name
            else:
                raise ps.StateError('Step-based Test Cases are retired. Import a single .py into the Repository.', 410)
            try: environment = te.configuration(task.environment_config, require_host=batches.needs_host(definition))
            except ValueError as error: raise ps.StateError(str(error))
            task.execution_worker_id = session_id
            membership.status = "Running"
            session.commit()
        except Exception as error:
            session.rollback()
            return jsonify(error=str(error)), getattr(error, "code", 500)
        finally:
            session.close()

    msg_queue = queue.Queue()
    input_queue = queue.Queue()
    run_sessions[session_id] = {
        "queue": msg_queue,
        "input_queue": input_queue,
        "status": "running",
        "thread": None,
        "stop_requested": False,
        "activity_at": time.time(),
        "cancel_event": threading.Event(),
        "project_id": project_id,
        "listeners": [],
        "log_history": [],
        "tc_name": tc_name,
        "task_id": task_id,
        "testcase_id": testcase_id,
        "execution_token": execution_token,
        "session_id":session_id, "managed":managed,
    }

    if project_id:
        locked_project_ids.add(project_id)
        print(f"[API] Project {project_id} execution started; global read-only lock enabled.")

    def execute_in_thread():
        original_put = msg_queue.put
        def put_msg(msg):
            if session_id in run_sessions:
                if managed and msg and msg.get('type') == 'case_summary' and msg.get('deferred'):
                    run_sessions[session_id]['pending_summary'] = msg['summary']
                    return
                if managed and msg and msg.get('type') in ('input_required','input_resolved'):
                    batches.record(DbSession,run_sessions[session_id],msg)
                if msg is not None:
                    run_sessions[session_id]["activity_at"] = time.time()
                    msg["activity_at_ms"] = int(run_sessions[session_id]["activity_at"] * 1000)
                    run_sessions[session_id]["log_history"].append(msg)
                for q in list(run_sessions[session_id]["listeners"]):
                    q.put(msg)
            original_put(msg)
        msg_queue.put = put_msg
        # ── 建立 log 目錄與本次執行的 log 檔 ────────────────────────────
        timestamp = datetime.datetime.now(TAIPEI).strftime("%Y%m%d_%H%M%S")
        safe_tc_name = "".join([c if c.isalnum() or c in "-_" else "_" for c in tc_name]).strip("_")
        if not safe_tc_name:
            safe_tc_name = "Custom_TestCase"
            
        log_dir = os.path.join(WORKSPACE_DIR, "logs")
        os.makedirs(log_dir, exist_ok=True)
        log_files, result_file = open_log_files(log_dir, task_log_name, tc_name, task_id, testcase_id)
        result_log_path = os.path.join(log_dir, log_files['test'])
        log_header = (f"=== Web UI Run Log ===\nTask: {task_log_name}\nTask ID: {task_id}\n"
                      f"TestCase: {tc_name}\nTestCase ID: {testcase_id}\nTimestamp: {timestamp}\n"
                      + "=" * 40 + "\n\n")
        if managed:
            if prior_log: result_file.write(prior_log+'\n=== Recovery ===\n')
        result_file.write(log_header)
        result_file.close()
        if managed:
            batches.record(DbSession,run_sessions[session_id],dict(type='log_path',name=log_files['test']))
        msg_queue.put({'type': 'log', 'text': log_header[:-1]})
        run = run_sessions[session_id]
        config = dict(environment=environment, settings=case_settings, module=case_module,
                      session_id=session_id, name=tc_name, root=MAIN_PROGRAM_DIR,
                      framework_root=str(Path(BASE_DIR).parent / 'main_program'), log_path=result_log_path)
        if managed:
            config.update(snapshot=definition['source'],metadata=definition['metadata'],history=history,recovery=recovery,
                          case_scope=case_scope)
            run['record']=lambda event:batches.record(DbSession,run,event)
        context = {}
        duration_ms = None
        try:
            if not run['stop_requested']:
                started_ns = time.monotonic_ns()
                run['started_ns'] = started_ns
                try:
                    state, verdict = run_case_worker(config, run, msg_queue.put)
                finally:
                    duration_ms = (time.monotonic_ns() - started_ns) // 1_000_000
                    if managed:
                        duration_ms += prior_duration
                    run['duration_ms'] = duration_ms
                run['status'] = state
                context['_tc_status'] = verdict
        except Exception as error:
            run['status'] = 'error'
            msg_queue.put({'type': 'error', 'text': f'Execution worker failed: {error}'})
        finally:
            stopped = run['stop_requested']
            if stopped:
                run['status'] = 'stopped'
                msg_queue.put({'type': 'status', 'text': 'Execution was stopped by the operator.'})
            with open(result_log_path, 'a+', encoding='utf-8') as output:
                case_log = CaseLog(output, msg_queue.put)
                case_log.records = [e['log_record'] for e in run['log_history'] if 'log_record' in e]
                deferred = 'pending_summary' in run
                if not deferred and (stopped or not any(r['kind'] == 'finish' for r in case_log.records)):
                    verdict = context.get('_tc_status') if run['status'] == 'done' else None
                    status = 'Stopped' if stopped else {'ERROR':'Error','PASS':'Pass','BLOCK':'Block','CP':'C-PASS','C-PASS':'C-PASS'}.get(verdict, 'Fail')
                    if managed and not stopped and run['status'] in ('error','interrupted'):
                        status = 'Interrupted'
                    errors = [e.get('error') or e.get('text') for e in run['log_history'] if e.get('error') or e['type'] == 'error']
                    reason = 'Execution stopped by operator' if stopped else next((e for e in reversed(errors) if e), 'Execution finished')
                    case_log.recover_open_step(reason, stopped=stopped)
                    case_log.finish(status, reason)
                end_time = format_timestamp(datetime.datetime.now(TAIPEI))
                title = 'End of worker log' if deferred else 'End of Log'
                footer = '\n' + '=' * 40 + f'\n=== {title} ===\nTime: {end_time}\n'
                output.write(footer)
                msg_queue.put({'type': 'log', 'text': footer[:-1]})
            if managed and not stopped and run['status'] in ('interrupted','error'):
                run['interruption']=next((m.get('text') for m in reversed(run['log_history']) if m.get('type')=='error'),
                                         'Worker interrupted. Verify connections and retry.')
                return
            if task_id:
                result_session = DbSession()
                try:
                    ps.begin_write(result_session)
                    stopped = run_sessions[session_id].get("stop_requested") or run_sessions[session_id]["status"] == "stopped"
                    verdict = locals().get("context", {}).get("_tc_status") if run_sessions[session_id]["status"] == "done" else None
                    outcome = "TBD" if stopped else {"ERROR":"Error","PASS":"Passed","BLOCK":"Block","CP":"C-PASS","C-PASS":"C-PASS"}.get(verdict, "Failed")
                    with open(result_log_path, encoding="utf-8") as result_log:
                        latest_log = result_log.read()
                    # Persist this testcase's current structured evidence before the stream closes.
                    # SSE-only failures are otherwise lost when the operational session disappears.
                    events = list(run_sessions[session_id].get("log_history", []))
                    case_details = [dict(event) for event in events if event.get("type") in ("case_start", "case_done")]
                    errors = [event.get("error") or event.get("text") for event in events
                              if event.get("type") == "error" or
                              (event.get("type") == "case_done" and event.get("result") == "FAIL")]
                    errors = [error for error in errors if error]
                    if case_details or errors:
                        details_time = format_timestamp(datetime.datetime.now(TAIPEI))
                        evidence = ["", "=== Current execution details ===", f"Time: {details_time}"]
                        for event in case_details:
                            if event.get("type") == "case_done":
                                evidence.append(f"Test Case: {event.get('result')} {event.get('case_name', '')} {event.get('error', '')}".rstrip())
                        evidence.extend(f"[ERROR] {error}" for error in errors)
                        details_text = "\n".join(evidence)
                        latest_log += details_text + "\n"
                        msg_queue.put({'type': 'log', 'text': details_text})
                    summary = run.get('pending_summary') or next(
                        (e['summary'] for e in events if e['type']=='case_summary'), {})
                    if managed:
                        batch = result_session.get(ExecutionBatch, task_id)
                        journal = batches.events(result_session, batch, testcase_id)
                        if batches.unresolved(journal):
                            run['interruption'] = 'Command outcome unknown. Verify before proceeding.'
                            return
                        if stopped:
                            summary = batches.stopped_result(batch, journal)
                            outcome = ps.canonical_status(summary.get('status','NR'))
                    data = dict(id=testcase_id, execution_token=execution_token, status=outcome,
                                duration_ms=duration_ms, executed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                                result=dict(summary, status=outcome, events=case_details, errors=errors,
                                            log_records=case_log.records), log_text=latest_log, api_log_text='')
                    if managed:
                        task = ps.require(result_session,Task,task_id)
                        ps.check_execution_token(task,execution_token)
                        if task.execution_worker_id != session_id:
                            raise ps.StateError('Stale worker',409)
                        if safety.stage(result_session,task,batch,data):
                            data['result']['log_files'] = log_files
                            result_session.commit()
                            return
                    ps.save_result(result_session, task_id, data)
                    if single_execution:
                        saved = result_session.query(TaskTestCase).filter_by(task_id=task_id, testcase_id=testcase_id).one()
                        result_data = json.loads(saved.result_json)
                        result_data.update(modified_at=case_modified_at, plan_settings_revision=case_revision,
                                           settings=case_settings, log_files=log_files,
                                           report_definition={key:definition['metadata'].get(key) for key in ('description', 'test_method', 'spec_ref', 'test_type', 'compliance')})
                        if managed:
                            batch=result_session.get(ExecutionBatch,task_id)
                            result_data['recovery']=batches.events(result_session,batch,testcase_id,False)
                            result_data['report_definition']=batches.report_definition(
                                result_data['report_definition'],batches.events(result_session,batch,testcase_id))
                            current=ps.require(result_session,TestCase,testcase_id)
                            if json.loads(current.settings_json or '{}')!=case_settings:
                                saved.mark_for_retest('Parameter Modified')
                            if sc.script_file(MAIN_PROGRAM_DIR,current).read_text(encoding='utf-8')!=definition['source']:
                                saved.mark_for_retest('Case Modified')
                            if not stopped or run.get('stop_scope')=='case': batches.advance(batch)
                        saved.result_json = json.dumps(result_data, ensure_ascii=False)
                    result_session.commit()
                except Exception as persistence_error:
                    result_session.rollback()
                    run_sessions[session_id]["status"] = "error"
                    msg_queue.put({"type": "error", "text": f"Result persistence failed: {persistence_error}"})
                    if managed:
                        run['interruption']='Could not save the result. Verify the DUT before retrying.'
                        return
                    try:
                        ps.begin_write(result_session)
                        ps.save_result(result_session, task_id, {"id": testcase_id, "execution_token": execution_token, "status": "Error", "result": {"error": type(persistence_error).__name__}, "duration_ms": duration_ms})
                        result_session.commit()
                    except Exception:
                        result_session.rollback()
                    finally:
                        run_sessions[session_id]["stop_requested"] = True
                finally:
                    result_session.close()
            if project_id and project_id in locked_project_ids:
                locked_project_ids.discard(project_id)
                print(f"[API] Project {project_id} execution finished; global lock released.")
            print(f"[Log] Test log saved: {result_log_path}")



    def release_worker():
        if not task_id: return
        with DbSession() as release_session:
            ps.begin_write(release_session)
            task = ps.require(release_session, Task, task_id)
            ps.check_execution_token(task, execution_token)
            if task.execution_worker_id != session_id: raise ps.StateError("Worker admission changed", 409)
            task.execution_worker_id = None
            run = run_sessions[session_id]
            if managed:
                batch = release_session.get(ExecutionBatch,task_id)
                lock = safety.owner(release_session,task)
                item = safety.top(lock)
                if (lock.pending_result or task.execution_stop_requested or
                        (item and (item['state'] != 'Pending' or run['status']=='error'))):
                    if safety.prepare(release_session,task,batch,WORKSPACE_DIR,worker_error=run['status']=='error'):
                        release_session.commit()
                        return
            if managed and not task.execution_stop_requested and (run.get('interruption') or run['status']=='error'):
                row=release_session.query(TaskTestCase).filter_by(task_id=task_id,testcase_id=testcase_id).one()
                row.duration_ms=run.get('duration_ms',row.duration_ms)
                batches.pause(release_session, task, release_session.get(ExecutionBatch,task_id),
                              run.get('interruption','Execution worker failed.'))
            elif (task.execution_stop_requested or run["status"] == "error"
                    or (run.get("stop_requested") and run.get("stop_scope") != "case")):
                ps.finish_execution(release_session, task_id, execution_token)
            release_session.commit()

    def guarded_execute():
        try:
            if task_id:
                with DbSession() as admission_session:
                    task = ps.require(admission_session, Task, task_id)
                    ps.check_execution_token(task, execution_token)
                    if task.execution_stop_requested:
                        run_sessions[session_id]["stop_requested"] = True

            execute_in_thread()
        except Exception as error:
            run_sessions[session_id]["status"] = "error"
            if task_id and not managed:
                with DbSession() as failed_session:
                    try:
                        ps.begin_write(failed_session)
                        ps.save_result(failed_session, task_id, {"id": testcase_id, "execution_token": execution_token, "status": "Error", "result": {"error": type(error).__name__}})
                        failed_session.commit()
                    except Exception:
                        failed_session.rollback()
            msg_queue.put({"type": "error", "text": f"Execution setup failed: {error}"})
        finally:
            try:
                release_worker()
            except Exception as error:
                run_sessions[session_id]["status"] = "error"
                msg_queue.put({"type": "error", "text": f"Execution finalization failed: {error}"})
            run_sessions[session_id]['closed'] = True
            msg_queue.put(None)

    t = threading.Thread(target=guarded_execute, daemon=True)
    run_sessions[session_id]["thread"] = t
    try:
        t.start()
    except Exception as error:
        run_sessions[session_id]["status"] = "error"
        release_worker()
        return jsonify(error=f"Worker could not start: {error}"), 500

    return jsonify({"session_id": session_id, "status": "started"})


# ============================================================================
# API: Update Task TestCase status and BUG ID.
# ============================================================================


# ============================================================================
# API 8: 讀寫 Config.yaml (BMC 設定)
# ============================================================================
@app.route("/api/config", methods=["GET"])
@app.route("/api/settings", methods=["GET", "POST"])
def retired_global_settings():
    return jsonify(error='Connection settings belong to a Task. Use /api/tasks/<task_id>/settings.'), 410


# ============================================================================
# API: Load latest Task execution results.
# ============================================================================




# ============================================================================
# API 6: 中斷測試
# ============================================================================
@app.route("/api/stop", methods=["POST"])
def stop_testcase():
    data = request.json
    session_id = data.get("session_id")
    if session_id in run_sessions:
        run = run_sessions[session_id]
        if run.get("task_id"):
            with DbSession() as stop_session:
                try:
                    ps.begin_write(stop_session)
                    if run.get('managed'):
                        raise ps.StateError('Stop this Task from Execution.',409)
                    ps.check_execution_token(ps.require(stop_session, Task, run["task_id"]), data.get("execution_token"))
                    if data.get("execution_token") != run.get("execution_token"): raise ps.StateError("Stale execution", 409)
                except ps.StateError as error:
                    return jsonify(error=str(error)), error.code
        ps.request_worker_stop(run)
        return jsonify({"status": "ok"})
    return jsonify({"error": "Session not found"}), 404


# ============================================================================
# API 7: Server-Sent Events - 串流執行結果
# ============================================================================
@app.route("/api/stream/<session_id>", methods=["GET"])
def stream_results(session_id):
    run = run_sessions.get(session_id)
    if run is None:
        return jsonify({"error": "Execution session not found"}), 404

    sub_queue = queue.Queue()
    run["listeners"].append(sub_queue)

    def generate():
        try:
            # 1. 先回放歷史日誌快照
            history = list(run.get("log_history", []))
            for h_msg in history:
                if h_msg.get('type') in ('input_required', 'input_resolved'): continue
                yield f"data: {json.dumps(h_msg, ensure_ascii=False)}\n\n"

            pending = run.get('input_prompt')
            if pending is not None:
                yield f"data: {json.dumps({'type': 'input_required', 'text': pending}, ensure_ascii=False)}\n\n"

            if run.get('closed'):
                yield f"data: {json.dumps({'type': 'end'})}\n\n"
                return
            # 2. 監聽後續即時廣播
            while True:
                try:
                    msg = sub_queue.get(timeout=60)
                    if msg is None:
                        yield f"data: {json.dumps({'type': 'end'})}\n\n"
                        break
                    yield f"data: {json.dumps(msg, ensure_ascii=False)}\n\n"
                except queue.Empty:
                    yield f"data: {json.dumps({'type': 'heartbeat'})}\n\n"
        finally:
            if sub_queue in run["listeners"]:
                run["listeners"].remove(sub_queue)

    return Response(generate(), mimetype="text/event-stream",
                    headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.route("/")
def index():
    return send_from_directory(os.path.join(BASE_DIR, "static"), "index.html")




ps.install_routes(app, globals())
sc.register(app, globals())
import project_information
project_information.register(app, globals())
tm.register(app, globals())
with DbSession() as plan_name_session:
    ps.begin_write(plan_name_session)
    ps.migrate_plan_names(plan_name_session)
    plan_name_session.commit()

if __name__ == "__main__":
    print("=" * 60)
    print("  Redfish Test Manager - Web UI")
    print("  Available at http://localhost:5000 or http://<server-ip>:5000")
    print("=" * 60)
    app.run(host="0.0.0.0", debug=True, port=5000, threaded=True, use_reloader=False)

