const test = require('node:test');
const assert = require('node:assert/strict');
require('../static/execution_log_events.js');
require('../static/log_evidence.js');
require('../static/log_projection.js');

const {project,time,duration} = LogProjection;
const rule = '='.repeat(72), dash = '-'.repeat(72);
const base = {version:1,view:'full',task_id:'t',id:'c',run_id:'r',phase:'Saved'};
const action = rule+'\nStep 1 | Action | Work\nTime: 2026-01-01 09:00:00\n';
const outcome = rule+'\nStep 1 | Outcome\nTime: 2026-01-01 09:00:00\nStatus: Completed\nOutcome: Success\n';
const cp = rule+'\nStep 1 | Checkpoint A | Verify\nTime: 2026-01-01 09:00:00\n'+dash+'\nJudgement: FAIL\n';
const step = {step:1,action:'Work',checkpoints:[{label:'A',key:'different_key'}]};
const stamp = '2026-12-22T23:59:59.999801+08:00';
const fact = (type,position,fields={})=>({type,step:1,run_attempt:0,position,timestamp:stamp,...fields});
const command = (stage,position,fields={})=>fact('command',position,
  {tool:'http',key:'op',stage,attempt:stage==='prepared'?null:1,...fields});

test('time preserves precision, Taipei rollover, elapsed rounding and unknown duration',()=>{
  assert.equal(time('2026-12-22T16:00:00.987990Z'),'00:00:00.987');
  assert.equal(time('2026-12-22 23:01:02'),'23:01:02');
  assert.equal(time(null),'—');
  assert.equal(duration(stamp,'2026-12-23T00:00:00.000101+08:00'),0);
  assert.equal(duration(stamp,'2026-12-23T00:00:07.507312+08:00'),7508);
  assert.equal(duration(stamp,'2021-01-01T00:00:00Z'),null);
  assert.equal(duration(stamp,null),null);
});

test('event order comes from the journal across clock rollback and same-millisecond events',()=>{
  const facts = [fact('step_start',0),fact('input_required',1),fact('interruption',2),
    fact('cp_start',3,{key:'different_key'}),
    fact('observation',4,{key:'different_key',sequence:1,observation_id:'OBS8',judgement:'FAIL',
      actual:0,reason:'why',evidence_pool:0}),fact('cp_finish',5,{key:'different_key',status:'Completed'}),
    fact('outcome',6,{timestamp:'2026-12-22T21:00:00.111111+08:00'}),fact('step_finish',7)];
  const log_text = action+outcome+cp;
  const s = {...base,steps:[step],facts,log_text,evidence_pools:[['foo/EV0001','bar/EV0001']]};
  const before = JSON.stringify(s);
  const model = project(s);
  assert.equal(JSON.stringify(s),before);
  assert.deepEqual(model.events.map(r=>r.kind),['Step','Checkpoint','Outcome']);
  assert.equal(model.events[0].clock.notes.length,2);
  assert.equal(model.events[1].displayTime,'23:59:59.999');
  assert.deepEqual(model.structured.byLabel['1A'].rows[0].evidence_ids,s.evidence_pools[0]);
  assert.equal(model.structured.byLabel['1A'].rows[0].actual,0);
  assert.equal([...model.events].sort((a,b)=>a.start-b.start).map(e=>model.raw.slice(e.start,e.end)).join(''),log_text);
});

test('one disposal has one time, no invented duration, and a single skip can have a start',()=>{
  const all = project({...base,steps:[step],log_text:action+outcome+cp,
    facts:[fact('dispose',0,{first:1,last:1,status:'Skipped'})]});
  assert.ok(all.events.every(e=>e.time===stamp && e.status==='SKIP' && e.clock.durationMs===null));
  const single = project({...base,steps:[step],facts:[fact('cp_start',0,{key:'different_key'}),
    fact('cp_finish',1,{key:'different_key',status:'Skipped'})]});
  assert.equal(single.events.length,1);
  assert.equal(single.events[0].clock.durationMs,0);
  assert.equal(single.events[0].start,null);
});

test('HTTP retries, errors, unfinished dispatch and same short EV in a new attempt stay distinct',()=>{
  const facts = [command('prepared',0),command('dispatching',1),command('uncertain',2,
    {error:{kind:'timeout'},evidence_ids:['old.0/EV0001']}),
    command('dispatching',3,{attempt:2}),command('received',4,{attempt:2,evidence_ids:['old.0/EV0002']}),
    command('prepared',5,{run_attempt:1}), command('dispatching',6,{run_attempt:1}),
    command('received',7,{run_attempt:1,evidence_ids:['new.1/EV0001']}),
    command('dispatching',8,{run_attempt:1,key:'next'})];
  const m = project({...base,facts,phase:'Interrupted'});
  assert.deepEqual(m.events.map(r=>r.command.phasePositions),[[0,1,2],[3,4],[5,6,7],[8]]);
  assert.equal(m.events[0].clock.source,'HTTP error');
  assert.equal(m.events[3].command.stage,'dispatching');
  assert.deepEqual(Object.keys(m.evidence),['new.1/EV0001']);
  assert.equal(m.evidence['new.1/EV0001'],2);
  const duplicate = project({...base,facts:[command('received',0,{evidence_ids:['a/EV0001']}),
    command('received',1,{evidence_ids:['a/EV0001']})]});
  assert.equal(duplicate.evidence['a/EV0001'],undefined);
  assert.ok(duplicate.limitations.includes('ambiguous_evidence'));
});

test('old text, unknown version, missing time and stale selection fail safely',()=>{
  const legacy = project({...base,version:20,log_text:action+outcome,steps:[step],facts:[fact('step_start',0)]});
  assert.equal(legacy.events[0].displayTime,'09:00:00');
  assert.deepEqual(legacy.facts,[]);
  assert.ok(legacy.limitations.includes('unsupported_view'));
  const partial = project({...base,steps:[step],facts:[fact('step_start',0,{timestamp:null})],log_text:action});
  assert.equal(partial.events[0].displayTime,'—');
  assert.equal(partial.events[0].clock.rawTime,'2026-01-01 09:00:00');
  for (const k of ['task_id','id','run_id']) assert.throws(()=>project(base,{[k]:'other'}),/Stale/);
});

test('Cleanup publication outranks provisional worker time and manual override',()=>{
  const log_text = rule+'\nFinal result\nTime: 2026-12-23 00:00:01\n'+dash+'\nResult: Block\n';
  const records = [{kind:'cleanup',key:'restore',state:'Waived'},{kind:'finish',timestamp:'2026-12-22T16:00:01.777Z'}];
  const saved = {...base,log_text,records,facts:[fact('final',0,{status:'PASS'})],
    execution_status:'Block',manual_override:{status:'Passed'}};
  const m = project(saved);
  assert.equal(m.events[0].displayTime,'00:00:01.777');
  assert.equal(m.events[0].status,'BLOCK');
  assert.equal(m.manualOverride.status,'Passed');
  const live = project({...saved,phase:'Cleanup',execution_status:null});
  assert.equal(live.events[0].kind,'Worker');
  assert.equal(live.events[0].status,'');
});

test('UTF-16 ranges on renamed headers use independent path, name and exact value, never body text',()=>{
  const name='X-Route', value='💾; x=/bad; y=/next; note="x=/bad"';
  const headers = [[name,value],[name,'x=/bad']];
  const block = '💾\r\nResponse headers:\r\n'+JSON.stringify({[name]:headers.map(h=>h[1])},null,2)
    .replaceAll('\n','\r\n')+'\r\nBody (original text):\r\nx=/bad';
  const failure = details=>({judgement:'FAIL',evidence_ids:['x/EV1'],actual:{diagnostics:details}});
  const x = {where:'X-Route[0]/x',token:'x',recorded:'/bad'};
  const y = {where:'X-Route[0]/y',token:'y',recorded:'/next'};
  const locate = (...obs)=>LogEvidence.spans(block,headers,obs).map(([a,b])=>block.slice(a,b));
  assert.deepEqual(locate(failure([x])),[]);
  assert.deepEqual(locate(failure([x,x,y]),failure([x,x,y])),['x=/bad','y=/next','x=/bad']);
  assert.deepEqual(locate(failure([{...x,header_index:2}])),['x=/bad']);
  assert.deepEqual(locate(failure([{...x,header_index:7}])),[]);
  assert.deepEqual(locate(failure([{...y,where:'other.y'}])),[]);
  assert.deepEqual(locate({...failure([y]),judgement:'PASS'}),[]);
  assert.deepEqual(locate({...failure([y]),evidence_ids:['one','two']}),[]);
  assert.deepEqual(LogEvidence.spans(block,[[name,'different']],[failure([y])]),[]);
  assert.deepEqual(LogEvidence.spans('Body (original text):\n'+block,headers,[failure([y])]),[]);
});


test('the workbench loads the read model without requesting full evidence during navigation',async t=>{
  const path = require('node:path');
  const {chromium} = require(process.env.BMC_PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const errors=[], calls=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('http://projection.test/**',route=>{
    const url=new URL(route.request().url()).pathname;
    if (!url.startsWith('/api/')) return route.fulfill({path:path.join(__dirname,'../static',url==='/'?'index.html':url.slice(1))});
    calls.push(url);
    return route.fulfill({json:{tasks:[],projects:[]}});
  });
  await page.goto('http://projection.test/');
  const data = await page.evaluate(({base,action,step,f})=>{
    const model = LogProjection.project({...base,log_text:action,steps:[step],facts:[f]});
    return [model.events[0].displayTime, model.events[0].end,typeof LogEvidence.spans];
  },{base,action,step,f:fact('step_start',0)});
  assert.deepEqual(data,['23:59:59.999',action.length,'function']);
  assert.ok(calls.every(path=>!path.endsWith('/logs')));
  assert.deepEqual(errors,[]);
});
