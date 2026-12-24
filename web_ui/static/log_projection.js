'use strict';

// Pure projection shared by the next viewer and offline export. Use the saved
// sequence for ordering, and keep raw offsets intact when moving a row.
globalThis.LogProjection = (() => {
  const key = (...parts) => JSON.stringify(parts);
  const notes = {input_required:'Input requested', input:'Input received', interruption:'Interruption',
    log_path:'Log reopened', recovery:'Recovery', record:'Record'};
  const stages = {prepared:'Prepare',dispatching:'Dispatch',received:'Response',uncertain:'Uncertain'};

  function time(stamp) {
    if (typeof stamp !== 'string') return '—';
    const match = /^(?:\d{4}-\d\d-\d\d[ T])?(\d\d:\d\d:\d\d)(?:[.,](\d+))?(Z|[+-]\d\d:?\d\d)?$/.exec(stamp);
    if (!match) return '—';
    let display = match[1];
    if (match[3]) {
      const ms = Date.parse(stamp.replace(' ','T').replace(',','.'));
      if (!Number.isFinite(ms)) return '—';
      display = new Date(ms+8*3600000).toISOString().slice(11,19);
    }
    return display+(match[2]?'.'+match[2].slice(0,3):'');
  }

  function duration(a,b) {
    // Measure before rounding. Do not subtract two already truncated timestamps.
    function micros(stamp) {
      const m = typeof stamp==='string' && /^(.*T\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d:\d\d)$/.exec(stamp);
      return m ? Date.parse(m[1]+m[3])*1000 + Number((m[2]||'').padEnd(6,'0').slice(0,6)) : NaN;
    }
    const diff = micros(b)-micros(a);
    return Number.isFinite(diff) && diff>=0 ? Math.round(diff/1000) : null;
  }

  function clock(source, fact, start, finish, events=[]) {
    const moments = [];
    if (start?.timestamp) moments.push(['Started',start.timestamp]);
    if (fact.timestamp && fact!==start && fact!==finish) moments.push([source==='Skip decision'?'Skipped':source,fact.timestamp]);
    if (finish?.timestamp) moments.push(['Finished',finish.timestamp]);
    const end = finish || (fact!==start ? fact : null);
    const elapsed = start?.timestamp && end?.timestamp ? [start.timestamp,end.timestamp] : null;
    return {source,serial:fact.serial,pos:fact.position,moments,elapsed,
      durationMs:elapsed ? duration(...elapsed) : null,notes:events.map(e=>[notes[e.type],e.timestamp])};
  }

  function commands(facts) {
    const items = [], pending = new Map();
    for (const fact of facts) {
      if (fact.type!=='command' || fact.tool!=='http' || !Object.hasOwn(stages,fact.stage)) continue;
      const id = key(fact.run_attempt,fact.step,fact.key,fact.command_id);
      let item = pending.get(id);
      if (!item || fact.stage==='prepared' || (item.attempt!=null &&
          (fact.stage==='dispatching' || fact.attempt!==item.attempt))) {
        item = {phases:[]};
        items.push(item);
        pending.set(id,item);
      }
      item.phases.push(fact);
      item.attempt = fact.attempt;
      if (fact.stage==='received' || fact.stage==='uncertain') pending.delete(id);
    }
    return items;
  }

  function project(snapshot, expected={}) {
    for (const k of ['task_id','id','run_id']) {
      if (Object.hasOwn(expected,k) && expected[k] !== snapshot[k]) throw Error('Stale Test Log');
    }
    const raw = typeof snapshot.log_text==='string' ? snapshot.log_text : '';
    const events = ExecutionLogEvents.parse(raw);
    const warnings = new Set(snapshot.limitations || []);
    const known = snapshot.version===1 && snapshot.view==='full';
    if (!known) warnings.add('unsupported_view');
    const expand = o => {
      if (!Object.hasOwn(o,'evidence_pool')) return o;
      const {evidence_pool,...rest} = o;
      const ids = snapshot.evidence_pools?.[evidence_pool];
      if (!Array.isArray(ids)) warnings.add('missing_evidence_pool');
      return {...rest,evidence_ids:ids || []};
    };
    const facts = known ? (snapshot.facts || []).map(expand) : [];
    const records = known ? snapshot.records || [] : [];
    const steps = known ? snapshot.steps || [] : [];
    const byLabel = Object.create(null), refs = Object.create(null), marks = {};
    const result = {raw,events,marks,structured:{byLabel},evidence:refs,limitations:[],
      taskName:snapshot.task_name,caseName:snapshot.case_name,runId:snapshot.run_id,phase:snapshot.phase,
      executionStatus:snapshot.execution_status,manualOverride:snapshot.manual_override, facts, steps, records,
      evidencePools:known ? snapshot.evidence_pools : []};
    const buckets = new Map();
    function index(id, row) {
      if (!buckets.has(id)) buckets.set(id,[]);
      buckets.get(id).push(row);
    }
    const headers = [];
    events.forEach((row,i)=>{
      const message = row.message || '';
      const match = /^Step (\d+) \| (?:Action|Command|Outcome|Checkpoint(?: ([A-Z]+))?)(?: \||$| ·)/.exec(message);
      const http = /^HTTP evidence #([^\s]+)/.exec(message);
      if (match) index(key(row.kind,Number(match[1]),match[2]),row);
      if (row.kind==='HTTP' && http) index(key('HTTP',http[1]),row);
      if (row.kind==='Header' && message.startsWith('Web UI Run Log')) headers.push(row);
      if (row.kind==='Result') index('Result',row);
      row.clock = {old:i,rawTime:row.time,source:!row.time?'Unavailable':
        /[.,]\d+/.test(row.time)?'Log time':'Log time (seconds)',
        moments:row.time?[['Log time',row.time]]:[],notes:[],elapsed:null};
    });

    function attach(row, fact, stamp) {
      if (!row || !fact) return;
      row.clock = {...row.clock,...stamp};
      row.time = fact.timestamp || '';
      row.runAttempt = fact.run_attempt;
    }
    function single(id) {
      const rows = buckets.get(id);
      if (rows?.length===1) return rows[0];
      if (rows?.length>1) warnings.add('ambiguous_text');
    }
    function explicit(kind, step, label, fact, title) {
      const id = key(kind,step,label);
      const row = single(id);
      if (row || !fact || buckets.has(id)) return row;
      const extra = {kind,message:title || kind,status:fact.judgement || '',anomalies:[],
        start:null,end:null,clock:{old:null,rawTime:'',source:'Unavailable',moments:[],notes:[],elapsed:null}};
      events.push(extra);
      return extra;
    }
    const current = snapshot.attempt ?? facts.at(-1)?.run_attempt ?? 0;
    const history = facts.filter(f=>f.run_attempt===current);
    const controls = history.filter(f=>Object.hasOwn(notes,f.type));
    const entries = new Map(), observations = new Map();
    for (const f of history) {
      const id = key(f.type,f.step,f.key);
      if (f.type==='observation') {
        if (!observations.has(id)) observations.set(id,[]);
        observations.get(id).push(f);
      } else entries.set(id,f);
    }
    const logs = facts.filter(f=>f.type==='log_path');
    // A resumed attempt can open a new file while the first Step is still running.
    const sections = records.filter(r=>r.kind==='section');
    if (logs.length===headers.length) headers.forEach((row,i)=>{
      const log = logs[i];
      attach(row,log,{...clock(i?'Log reopened':'Log registered',log),source:'Log registered'});
      const section = events[row.clock.old+1];
      if (section?.kind!=='Section') return;
      section.clock.pos = log.position+0.5;
      if (i===headers.length-1) {
        const record = sections.find(r=>r.title===section.message);
        if (record?.timestamp) attach(section,record,{...clock('Logged',record),source:'Section logged',pos:section.clock.pos});
      }
    });

    const skips = history.filter(f=>f.type==='dispose');
    const failures = new Map();
    for (const step of steps) {
      const n = step.step;
      const skip = skips.find(s=>s.first<=n && n<=s.last);
      const start = entries.get(key('step_start',n,null));
      const finish = entries.get(key('step_finish',n,null));
      const action = explicit('Step',n,null,start || skip,step.action);
      const outcomeFact = entries.get(key('outcome',n,null));
      const outcome = explicit('Outcome',n,null,outcomeFact || skip,outcomeFact?.result?.outcome);
      if (action) action.step = n;
      if (outcome) outcome.step = n;
      if (skip) {
        for (const row of [action,outcome]) if (row) {
          attach(row,skip,clock('Skip decision',skip));
          row.status = skip.status==='Skipped'?'SKIP':'NOT EXECUTED';
        }
      } else {
        if (start) {
          const waits = controls.filter(f=>f.position>start.position && (!finish || f.position<finish.position));
          attach(action,start,clock('Step started',start,start,finish,waits));
        }
        if (outcomeFact) attach(outcome,outcomeFact,clock('Outcome',outcomeFact));
      }
      for (const cp of step.checkpoints) {
        const id = cp.label ? n+cp.label : key(n,cp.key);
        const first = entries.get(key('cp_start',n,cp.key));
        const last = entries.get(key('cp_finish',n,cp.key)) || skip;
        // A legacy saved result may retain observations without a journal or text block.
        // Keep that checkpoint readable without assigning a guessed timestamp.
        const savedOnly = !raw && cp.observations?.length ? cp : null;
        const row = explicit('Checkpoint',n,cp.label || id,last || first || savedOnly,cp.expected);
        const journal = observations.get(key('observation',n,cp.key)) || [];
        const saved = cp.observations || [];
        const obs = journal.map(({position,type,serial,run_attempt,...o})=>({...o,position,serial}));
        const seen = new Set(obs.map(o=>o.observation_id));
        for (const o of saved) {
          if (Number.isInteger(o)) continue;
          if (!o.observation_id || !seen.has(o.observation_id)) obs.push(expand(o));
        }
        if (journal.length && saved.length && journal.length!==saved.length) warnings.add('partial_observations');
        const {observations:unused,...definition} = cp;
        byLabel[id] = {...definition,rows:obs};
        if (row) {
          row.step = n;
          row.checkpoint = id;
          if (last) {
            const skipped = ['Skipped','Not executed'].includes(last.status);
            if (skipped) row.status = last.status==='Skipped'?'SKIP':'NOT EXECUTED';
            attach(row,last,clock(skipped?'Skip decision':'Checkpoint finished',last,first,skipped?null:last));
          } else if (first) attach(row,first,clock('Checkpoint started',first,first));
        }
        for (const o of obs) {
          if (o.judgement!=='FAIL' || !Array.isArray(o.evidence_ids) || o.evidence_ids.length!==1) continue;
          const ref = o.evidence_ids[0];
          if (!failures.has(ref)) failures.set(ref,[]);
          failures.get(ref).push(o);
        }
      }
    }

    const http = commands(facts);
    const counts = new Map();
    for (const item of http) {
      const last = item.phases.at(-1);
      const id = last.evidence_ids?.at(-1);
      if (id) counts.set(id,(counts.get(id)||0)+1);
    }
    for (const item of http) {
      const last = item.phases.at(-1);
      const id = last.evidence_ids?.at(-1);
      const unique = id && counts.get(id)===1;
      if (id && !unique) warnings.add('ambiguous_evidence');
      let row = unique && single(key('HTTP',id));
      if (!row) {
        // An interrupted command has no rendered HTTP block. Preserve its
        // acknowledged phases without manufacturing a response or raw offset.
        row = {kind:'HTTP',message:[last.method,last.uri || last.request_uri,last.stage].filter(Boolean).join(' '),
          status:'',anomalies:[],start:null,end:null,clock:{old:null,rawTime:''}};
        events.push(row);
      }
      const name = last.error?'HTTP error':last.stage==='received'?'HTTP response':'HTTP '+stages[last.stage];
      const stamp = clock(name,last);
      stamp.moments = item.phases.map(f=>[f.error?'Error':stages[f.stage],f.timestamp]);
      attach(row,last,stamp);
      row.evidenceId = id || null;
      row.command = {step:last.step,key:last.key,attempt:last.attempt,stage:last.stage,error:last.error,
        phasePositions:item.phases.map(f=>f.position),statusCode:last.status_code};
      if (unique && last.run_attempt===current && !warnings.has('observation_mismatch')) {
        row.linkable = true;
        if (row.start!==null && failures.has(id)) {
          row.ranges = LogEvidence.spans(raw.slice(row.start,row.end),last.headers,failures.get(id));
        }
      }
    }
    const terminal = single('Result');
    const final = history.findLast(f=>f.type==='final');
    const cleanup = records.filter(r=>r.kind==='cleanup');
    const published = records.findLast(r=>r.kind==='finish');
    if (cleanup.length && published) {
      for (const record of cleanup) {
        const title = 'Cleanup '+record.key+' '+record.state;
        const rows = events.filter(e=>e.kind==='Section' && e.message===title);
        if (rows.length===1) attach(rows[0],record,{...clock('Cleanup logged',record),pos:facts.length});
      }
      attach(terminal,published,{...clock('Cleanup finalized',published),pos:facts.length});
    } else if (final) attach(terminal,final,clock('Final result',final));
    if (terminal && snapshot.phase!=='Saved') {
      terminal.status = '';
      terminal.anomalies = [];
      terminal.kind = 'Worker';
    } else if (terminal && snapshot.execution_status) {
      const status = new Map([['Passed','PASS'],['Failed','FAIL'],['CP','C-PASS'],['Block','BLOCK'],
        ['Error','ERROR'],['TBD','NR']]).get(snapshot.execution_status) || snapshot.execution_status;
      terminal.status = status;
      terminal.anomalies = ['FAIL','C-PASS','BLOCK','ERROR'].includes(status)?[status]:[];
    }
    // Unmatched raw fragments retain their file order relative to the last
    // acknowledged anchor. Missing fields never inherit an adjacent timestamp.
    let anchor = -1;
    for (const row of events) {
      if (row.clock.pos!=null) anchor = row.clock.pos;
      else row.clock.pos = anchor;
      row.displayTime = time(row.time);
    }
    events.sort((a,b)=>a.clock.pos-b.clock.pos);
    events.forEach((row,i)=>{
      if (row.linkable) refs[row.evidenceId] = i;
      if (row.ranges?.length) marks[i] = row.ranges;
      delete row.ranges;
    });
    result.limitations = [...warnings];
    return result;
  }
  return {project,time,duration};
})();
