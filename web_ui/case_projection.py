"""Render explicit results in declaration order without deriving new judgements."""
import json
from collections import defaultdict
from datetime import datetime

from case_log import checkpoint_letter, http_lines
from taipei_time import TAIPEI


def details(values, *, milliseconds=False):
    lines = []
    if values.get('observation_id'):
        stamp = datetime.fromisoformat(values['timestamp']).astimezone(TAIPEI)
        lines.append('{} · #{} · {}'.format(values['observation_id'], values['sequence'],
            stamp.isoformat(sep=' ', timespec='milliseconds' if milliseconds else 'seconds')))
    for key in ('target_id','expected','actual','records','reason','note','evidence_ids'):
        if key not in values or (key in ('evidence_ids','records') and not values[key]):
            continue
        value = values[key]
        lines.append(key.replace('_',' ').capitalize() + ': ' +
                     (str(value) if key in ('reason','note','target_id') else json.dumps(value,ensure_ascii=False)))
    return lines


def evidence_by_step(result):
    groups = defaultdict(list)
    for key, event in result.get('evidence', {}).items():
        command = event.get('data', {})
        saved = event.get('generated', {})
        request = command.get('request', {})
        record = dict(evidence_id=key, step_number=command.get('step'), timestamp=event.get('timestamp'),
                      command_id=command.get('command_id'), route=command.get('route'), stage=command.get('stage'))
        if command.get('tool') == 'http':
            headers = defaultdict(list)
            for name, value in saved.get('headers') or []:
                headers[name].append(value)
            record.update(method=request.get('method','').upper(),uri=saved.get('uri',''),
                          status=saved.get('status_code'),request_headers=request.get('headers',{}),
                          headers=dict(headers),body=saved.get('text',''))
            lines = http_lines(record['method'],record['uri'],record['status'],record['request_headers'],
                               record['headers'],record['body'])
            for field in ('complete','size','sha256','attachment','omitted','error','verification'):
                if field in saved and saved[field] is not None:
                    lines.append(field + ': ' + json.dumps(saved[field],ensure_ascii=False))
            kind = 'http'
        else:
            kind = 'command'
            lines = [json.dumps(v,ensure_ascii=False) for v in (command,saved)]
        lines.insert(0, f"{record['timestamp']} · {record['route']} · {record['stage']}")
        groups[record['step_number']].append((kind,record,lines))
    return groups


def project(summary, methods, log):
    """Keep the typed export rows for historical consumers alongside lossless Step state."""
    failures, rows = [], []
    evidence = evidence_by_step(summary)
    if log:
        log.declare_methods(methods)
    for index, (step, method) in enumerate(zip(summary['steps'], methods)):
        number = step['step_number']
        prefix = f'Step {number} | '
        if log:
            log.section(prefix+'Action | '+method['step'])
            for kind, record, lines in evidence[number]:
                log._write(kind, kind.upper()+' evidence #'+record['evidence_id'], lines, **record)
        outcome = step.get('outcome') or {}
        state = step['status']
        status = {'Success':'COMPLETED','Failure':'FAILED'}.get(outcome.get('outcome'),
                 {'Skipped':'Skip','Error':'ERROR'}.get(state,state))
        kind = 'Command' if 'route' in method else 'Action'
        row = dict(outcome,step_number=number,type=kind,method_index=index,status=status,state=state)
        if step.get('reason'):
            row['reason'] = step['reason']
        if step['records']:
            row['records'] = step['records']
        rows.append(row)
        if log:
            log.section_checks += 1
            lines = ['Status: '+state]
            if outcome:
                lines.append('Outcome: '+outcome['outcome'])
            log._write('step',prefix+'Outcome',lines+details(row),step=method['step'],criteria=None,result=row,
                       method_type=kind,step_number=number,method_index=index)
        for pos,(key,definition) in enumerate(method.get('checkpoints',{}).items()):
            cp = step['checkpoints'][key]
            label = prefix+'Checkpoint '+checkpoint_letter(pos+1)
            reasons = dict.fromkeys(r['reason'] for r in cp['observations'] if r['judgement']=='FAIL')
            if reasons:
                failures.append(label+' | '+' '.join(reasons))
            for obs in cp['observations'] or [{}]:
                value = dict(obs,step_number=number,type='Checkpoint',checkpoint_id=key,
                             state=cp['status'],final_judgement=cp['judgement'],
                             status=obs.get('judgement') or ('Skip' if cp['status']=='Skipped' else cp['status']))
                if cp.get('reason'):
                    value['state_reason'] = cp['reason']
                    value.setdefault('reason',cp['reason'])
                rows.append(value)
                if log:
                    log._write('step',label+' | '+definition['expected'],[],step=definition['expected'],
                               criteria=None,result=value,method_type='Checkpoint',step_number=number,checkpoint_id=key)
    if log:
        log._flush_checkpoints()
    summary['method_results'] = rows
    error = (summary.get('error') or {}).get('message')
    summary['reason'] = ('\n'.join([f"{len(failures)} checkpoint{'s' if len(failures)!=1 else ''} failed.",*failures])
                         if failures else error or ' / '.join(summary['blocked']) or summary['status'])



def progress_log(summary, methods, original):
    """Append acknowledged facts for workers that exited before rendering the Step table."""
    if not summary.get('steps') or summary.get('method_results'):
        return original
    from io import StringIO
    from case_log import CaseLog
    output = StringIO()
    project(dict(summary), methods, CaseLog(output, lambda event: None))
    return (original or '') + output.getvalue()
