"""Read-only Test Log v1. Never serialize a replay event or a Case definition wholesale."""
from collections import Counter
import hashlib
import json

from case_log import checkpoint_letter, test_log_text
import execution_batch as batches


def _list(value):
    return value if isinstance(value, list) else []


def _dict(value):
    return value if isinstance(value, dict) else {}


def _pick(source, fields):
    return {k: source[k] for k in fields.split() if k in source}


def _read(value, warnings):
    if not value:
        return {}
    try:
        data = json.loads(value)
        if isinstance(data, dict):
            return data
    except (ValueError, RecursionError):
        pass
    warnings.add('invalid_record')
    return {}


_OBSERVATION = 'observation_id sequence step key judgement actual target_id expected reason note evidence_ids timestamp'
_FIELDS = {
    'log_path': '', 'input_required': '', 'input_resolved': '', 'input': '',
    'interruption': '', 'recovery': '', 'write_resolved': '', 'begin': '',
    'step_start': 'step', 'step_finish': 'step', 'record': 'step value',
    'cp_start': 'step key status', 'cp_finish': 'step key status judgement reason',
    'observation': _OBSERVATION, 'dispose': 'first last status reason',
    'outcome': 'step', 'block': 'reason', 'final': 'status',
    'command': 'step key stage tool attempt command_id',
    'cleanup_register': 'key', 'cleanup_state': 'key state reason', 'cleanup_probe': 'key state',
    'fault': 'step message', 'verification': 'key',
}
_OUTCOME = 'outcome actual reason note evidence_ids'


def _facts(history, warnings):
    # Position in the persisted array includes controls without a serial. A clock
    # adjustment must never move an acknowledged fact across another one.
    attempt = 0
    started = False
    for position, event in enumerate(history):
        kind = _dict(event).get('type')
        if not isinstance(kind, str) or kind not in _FIELDS:
            warnings.add('unsupported_event')
            continue
        if kind == 'begin':
            if started:
                attempt += 1
            started = True
        data = _dict(event.get('data'))
        fact = _pick(data, _FIELDS[kind])
        fact.update(type=kind, position=position, run_attempt=attempt, serial=event.get('serial'),
                    timestamp=event.get('timestamp') if 'serial' in event else event.get('time'))
        if kind == 'outcome':
            fact['result'] = _pick(_dict(data.get('result')), _OUTCOME)
        if kind == 'command':
            saved = _dict(event.get('generated'))
            fact.update(_pick(saved, 'evidence_ids status_code complete omitted size'))
            if saved.get('error'):
                fact['error'] = _pick(_dict(saved['error']), 'kind stage message') or True
            if data.get('tool') == 'http':
                # Only the already masked transport snapshot, never auth, environment,
                # input answers, attachment paths or credentials from the replay context.
                request = _dict(data.get('request'))
                fact['method'] = request.get('method')
                fact['request_uri'] = request.get('uri')
                fact.update(_pick(saved, 'uri headers text'))
        if kind == 'recovery':
            fact['action'] = event.get('action')
        yield fact
        if kind == 'recovery' and event.get('action') == 'restart':
            attempt += 1
            started = False


def _steps(result, methods, preview, warnings):
    states = {s['step_number']: s for s in _list(result.get('steps'))
              if isinstance(s, dict) and type(s.get('step_number')) is int}
    definitions = {m.get('step_number', n): m for n, m in enumerate(methods, 1)
                   if isinstance(m, dict) and type(m.get('step_number', n)) is int}
    for number in dict.fromkeys([*definitions, *states]):
        definition, state = definitions.get(number, {}), states.get(number, {})
        checks = _dict(state.get('checkpoints'))
        declared = _dict(definition.get('checkpoints'))
        item = dict(step=number, action=definition.get('step'), checkpoints=[],
                    **_pick(state, 'status reason'))
        if state.get('outcome'):
            item['outcome'] = _pick(_dict(state['outcome']), 'outcome reason' if preview else _OUTCOME)
        if not preview:
            item['records'] = _list(state.get('records'))
        for i, key in enumerate(dict.fromkeys([*declared, *checks]), 1):
            cp = _dict(checks.get(key))
            label = checkpoint_letter(i) if key in declared else None
            if not label:
                warnings.add('missing_definition')
            row = dict(key=key, label=label,
                       expected=cp.get('expected', _dict(declared.get(key)).get('expected')),
                       **_pick(cp, 'status judgement reason'))
            observations = _list(cp.get('observations'))
            row['counts'] = dict(Counter(o['judgement'] for o in observations
                                         if isinstance(o, dict) and isinstance(o.get('judgement'), str)))
            if preview:
                notes = dict.fromkeys(o['note'] for o in observations if isinstance(o, dict)
                                      and o.get('judgement') == 'C-PASS' and isinstance(o.get('note'), str))
                if notes:
                    row['note'] = '\n'.join(notes)
            else:
                row['observations'] = [_pick(o, _OBSERVATION) for o in observations if isinstance(o, dict)]
            item['checkpoints'].append(row)
        yield item


def _pack(facts, steps, warnings):
    """Intern repeated EV lists. Keep an OBS payload once when both sources agree."""
    pools = {}
    journal = {}

    def intern(record):
        refs = record.pop('evidence_ids', None)
        if isinstance(refs, list) and all(isinstance(i, str) for i in refs):
            record['evidence_pool'] = pools.setdefault(tuple(refs), len(pools))
        elif refs is not None:
            warnings.add('invalid_evidence')

    for fact in facts:
        if fact['type'] == 'observation':
            intern(fact)
            if isinstance(fact.get('observation_id'), str):
                journal[fact['observation_id']] = fact
    for step in steps:
        for cp in step['checkpoints']:
            for index, obs in enumerate(cp['observations']):
                intern(obs)
                fact = journal.get(obs.get('observation_id')) if isinstance(obs.get('observation_id'), str) else None
                if fact and all(k in fact and fact[k] == v for k, v in obs.items()):
                    cp['observations'][index] = fact['position']
                elif fact:
                    warnings.add('observation_mismatch')
    return list(pools)


def snapshot(session, task, row, tc, batch, workspace, preview=False):
    warnings = set()
    active = batch is not None and batches.status(batch)['current_case_id'] == tc.system_id
    if active:
        case = batch.snapshots[batch.cursor]
        methods = _list(case['metadata'].get('test_method'))
        history = batches.events(session, batch, tc.system_id, False)
        current = batches.events(session, batch, tc.system_id) if batch.attempt else history
        # The worker can still point at the previous file between restart
        # and acknowledgement of the new log_path.
        current_file = any(_dict(e).get('type') == 'log_path' and e.get('name') == batch.log_name
                           for e in current)
        raw = '' if preview or not current_file else batches.log_text(batch, workspace)
        result = {}
        if any(_dict(e).get('type') == 'begin' for e in current):
            from case_steps import progress
            from case_events import PlatformError
            try:
                result = progress(methods, current, batch.phase)
            except (PlatformError, KeyError, TypeError, IndexError, ValueError):
                warnings.add('partial_progress')
        phase = batch.phase
        name = case.get('name') or tc.configured_name
    else:
        result = _read(row.result_json, warnings)
        methods = _list(_dict(result.get('report_definition')).get('test_method'))
        history = _list(result.get('recovery'))
        raw = '' if preview else test_log_text(row.log_text, row.api_log_text)
        phase = 'Saved' if result or row.log_text or row.api_log_text else 'Empty'
        name = result.get('case_name') or tc.configured_name

    manual = _read(row.manual_override_json, warnings)
    # Never publish the execution token. Scope identifies an attempt across
    # live/completed reads. Legacy entries have only their saved membership.
    scopes = [_dict(e.get('generated')).get('scope') for e in history
              if _dict(e).get('type') == 'begin']
    restarts = sum(1 for e in history if _dict(e).get('type') == 'recovery' and e.get('action') == 'restart')
    attempt = batch.attempt if active else restarts
    scope = scopes[-1] if scopes else None
    if active and case.get('scope'):
        scope = f"{case['scope']}.{attempt}"
    identity = (task.id, tc.system_id, attempt, scope or row.executed_at or row.id)
    run_id = hashlib.sha256(json.dumps(identity).encode()).hexdigest() if phase != 'Empty' else None
    steps = list(_steps(result, methods, preview, warnings))
    payload = dict(version=1, view='preview' if preview else 'full', task_id=task.id, id=tc.system_id,
                   attempt=attempt, task_name=task.name, case_name=name,
                   phase=phase, run_id=run_id, executed_at=row.executed_at,
                   status=row.status, execution_status=None if active else result.get('status'),
                   manual_override=_pick(manual, 'status reason modified_at') or None,
                   steps=steps, needs_retest=bool(row.needs_retest))
    if preview:
        # A manual verdict alone is not an execution. Do not send the log or
        # expand the observation/evidence lists just to enable the reader.
        payload['has_log'] = bool(history or steps or (not active and (row.log_text or row.api_log_text)))
    else:
        facts = list(_facts(history, warnings))
        payload.update(log_text=raw, facts=facts, evidence_pools=_pack(facts, steps, warnings),
                       records=[_pick(e, 'kind timestamp title key state status')
                                for e in _list(result.get('log_records'))
                                if isinstance(e, dict) and e.get('kind') in ('section', 'cleanup', 'finish')])
        if not facts and (steps or raw):
            warnings.add('no_journal')
        if not raw and (steps or facts):
            warnings.add('no_text')
    payload['limitations'] = sorted(warnings)
    return payload
