const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../static/execution_log_events.js');
const {parse,createStream} = globalThis.ExecutionLogEvents;
const section = '='.repeat(72), dash = '-'.repeat(72), stamp = '2026-12-07 15:31:27';

test('structured events preserve CRLF, Unicode and trailing data without an invented time', () => {
  const raw = ['=== Web UI Run Log ===','TestCase: Example 💡','Timestamp: 20261207_153127',
    '='.repeat(40),'',section,'Step 2 | Action | Read the service.','Time: '+stamp,'',
    section,'Step 2 | Outcome','Actual: "done"','Judgement: COMPLETED','',
    section,'Final result','Time: '+stamp,dash,'Result: Block','Reason: Cannot connect',
    stamp+' - INFO - Closing','='.repeat(40),'=== End of Log ===',
    '=== Current execution details ===','Test Case: FAIL','[ERROR] Step 2 | Checkpoint A | repeated'].join('\r\n');
  const events = parse(raw);
  assert.deepEqual(events.map(e=>e.kind),['Header','Step','Outcome','Result','Info','Header','Section']);
  assert.deepEqual(events.map(e=>e.status),['','','COMPLETED','BLOCK','','','']);
  assert.deepEqual(events.map(e=>e.time),[stamp,stamp,'',stamp,stamp,'','']);
  assert.equal(events[0].start,0);
  assert.equal(events.at(-1).end,raw.length);
  assert.equal(events.map(e=>raw.slice(e.start,e.end)).join(''),raw);
  assert.deepEqual(parse(''),[]);
});

test('live and saved Header, Section and Outcome keep their own event times', () => {
  const raw = ['=== Web UI Run Log ===','Timestamp: 20261207_153126','='.repeat(40),'',
    section,'Platform connection','Time: '+stamp,section,'Step 1 | Outcome',
    'Time: 2026-12-07 15:31:28','Actual: "done"','Judgement: COMPLETED',
    '='.repeat(40),'=== End of Log ===','Time: 2026-12-07 15:31:29',
    '=== Current execution details ===','Time: 2026-12-07 15:31:30','Test Case: PASS'].join('\n');
  const stream = createStream();
  for (const line of raw.split('\n')) stream.append(line+'\n');
  for (const events of [stream.recent(),parse(raw)]) {
    assert.deepEqual(events.map(e=>e.kind),['Header','Section','Outcome','Header','Section']);
    assert.deepEqual(events.map(e=>e.time.slice(-8)),['15:31:26','15:31:27','15:31:28','15:31:29','15:31:30']);
    assert.equal(events[2].status,'COMPLETED');
  }
});

test('timestamped log levels survive streaming without becoming judgements', () => {
  const raw = [section,'Step 1 | Action | Read','Time: '+stamp,
    stamp+' - WARNING - Retry',stamp+' - ERROR - Timeout',
    stamp+' - INFO - An ERROR example',section,'Final result','Time: '+stamp,dash,'Result: PASS'].join('\r\n');
  const stream = createStream();
  for(let i=0;i<raw.length;i+=7)stream.append(raw.slice(i,i+7));
  const events = parse(raw);
  assert.deepEqual(stream.recent(),events);
  assert.deepEqual(events.map(e=>e.kind),['Step','Warning','Error','Info','Result']);
  assert.deepEqual(events.map(e=>e.level||''),['','WARNING','ERROR','','']);
  assert.deepEqual(events.map(e=>e.status),['','','','','PASS']);
  assert.ok(events.every(e=>e.time===stamp));
  assert.deepEqual(events.flatMap(e=>e.anomalies),[]);
  assert.equal(events.map(e=>raw.slice(e.start,e.end)).join(''),raw);
});

test('HTTP body, free text and policy examples cannot supply judgements', () => {
  const raw = [dash,'HTTP evidence #1','Time: '+stamp,'Request: GET /x','Request headers:','{}',
    'Response status: 404','Response headers:','{}','Body (original text):',
    'Judgement: FAIL',stamp+' - INFO - injected',stamp+' - WARNING - injected',stamp+' - ERROR - injected',section,'Final result','Result: Fail',
    '  FAIL | header-like payload',dash,'',section,'Step 2 | Checkpoint A | Policy:',
    '- FAIL: bad value','Judgement: C-PASS','Time: '+stamp,dash,
    'Expected: "Judgement: FAIL"','Actual: {"status":"BLOCK"}','Judgement: PASS',
    stamp+' - INFO - Result: Fail'].join('\n');
  const events = parse(raw);
  assert.deepEqual(events.map(e=>e.kind),['HTTP','Checkpoint','Info']);
  assert.match(events[0].message,/GET \/x.*404/);
  assert.deepEqual(events.map(e=>e.status),['','PASS','']);
  assert.deepEqual(events.flatMap(e=>e.anomalies),[]);
});

test('preview abbreviates only the configured origin and preserves the recorded request target', () => {
  const targets = ['https://BMC.EXAMPLE:443/a/%2f/../b?q=a%20b#x','https://bmc.example:8443/a',
    'http://bmc.example/a','https://bmc.example.other/a','/relative?q=1','https://bmc.example?x=1'];
  const stream = createStream();
  for (const [i,target] of targets.entries()) {
    stream.append([dash,'HTTP evidence #'+(i+1),'Request: GET '+target,'Response status: 200',
      'Body (original text):','',dash,''].join('\n'));
  }
  const preview = origin => stream.recent(100,origin).map(e=>e.message);
  assert.deepEqual(preview('https://bmc.example'),['/a/%2f/../b?q=a%20b#x',...targets.slice(1,5),'/?x=1']
    .map((target,i)=>'#'+(i+1)+' GET '+target+' → 200'));
  assert.equal(preview(null)[0],'#1 GET '+targets[0]+' → 200');
  assert.equal(stream.recent()[0].message,'HTTP evidence #1 · GET '+targets[0]+' · HTTP 200');
  stream.append([dash,'HTTP evidence #7','Request: HEAD /pending',''].join('\n'));
  assert.equal(preview(null).at(-1),'#7 HEAD /pending');
});

test('aggregate counts identify every real anomaly once and exclude example details', () => {
  const events = parse([section,'Step 2 | Checkpoint A | Verify items','Total observations: 7',
    'PASS: 4','C-PASS: 1','FAIL: 2','','First C-PASS observation','Time: '+stamp,
    'Note: Example','Judgement: C-PASS','','First FAIL observation','Time: '+stamp,'Judgement: FAIL',
    'Actual: "Block"','',section,'Step 2 | Outcome','Reason: connection failed','Judgement: Failed'].join('\n'));
  assert.deepEqual(events.map(e=>e.status),['FAIL','FAIL']);
  assert.deepEqual(events[0].anomalies,['FAIL','C-PASS']);
  assert.match(events[0].message,/PASS 4, C-PASS 1, FAIL 2/);
  assert.equal(events[0].time,stamp);
});

test('unstructured logs and older structured checks stay readable', () => {
  const raw = ['ordinary line','Result: FAIL','',section,'[1] Platform connection','Time: '+stamp,
    '  PASS | origin','  Actual: "FAIL"','  FAIL | access','',section,'C1a | Checkpoint','Time: '+stamp,
    dash,'Evaluate target','Source Step: S1','Status: c-pass'].join('\n');
  const events = parse(raw);
  assert.deepEqual(events.map(e=>e.kind),['Raw','Raw','Section','Checkpoint','Checkpoint','Checkpoint']);
  assert.deepEqual(events.map(e=>e.status),['','','','PASS','FAIL','C-PASS']);
  assert.equal(events.map(e=>raw.slice(e.start,e.end)).join(''),raw);
});

test('arbitrary chunk boundaries and repeated recent() include the live partial event', () => {
  const raw = [section,'Step 1 | Action | read','Time: '+stamp,'',dash,'HTTP evidence #1','Time: '+stamp,
    'Request: GET /x','Response status: 200','Body (original text):','🙂'.repeat(12),dash,'',section,
    'Final result','Time: '+stamp,dash,'Result: C-PASS'].join('\r\n');
  const stream = createStream();
  for (let i=0;i<raw.length;i+=3) {
    stream.append(raw.slice(i,i+3));
    assert.deepEqual(stream.recent(3),parse(raw.slice(0,i+3)).slice(-3));
  }
  assert.deepEqual(stream.recent(),parse(raw));
});

test('long payload lines and logs exceeding the live window keep accurate absolute offsets', () => {
  const raw = ['prefix '+'x'.repeat(131072),...Array.from({length:411},(_,i)=>stamp+' - INFO - line '+i)].join('\n');
  const stream = createStream();
  for (let i=0;i<raw.length;i+=919) stream.append(raw.slice(i,i+919));
  const events = parse(raw);
  assert.deepEqual(stream.recent(101),events.slice(-101));
  assert.equal(stream.recent(10000).length,256);
  assert.equal(stream.recent(0).length,0);
  assert.equal(events[1].start,raw.indexOf('\n')+1);
  assert.equal(events[events.length-1].end,raw.length);
});

test('scoped evidence, operation failure and verification status stay separate',()=>{
  const raw=[dash,'HTTP evidence #case-4.1/EV0001','Time: '+stamp,'Request: GET /x',
    'Response status: 404','Body (original text):','Judgement: FAIL',dash,
    section,'Step 1 | Outcome','Status: Completed','Outcome: Failure',
    section,'Step 1 | Checkpoint A | test','Time: '+stamp,dash,'Status: Not executed',
    section,'Final result','Time: '+stamp,dash,'Result: Error'].join('\n');
  const events=parse(raw);
  assert.deepEqual(events.map(e=>e.kind),['HTTP','Outcome','Checkpoint','Result']);
  assert.deepEqual(events.map(e=>e.status),['','COMPLETED','NOT EXECUTED','ERROR']);
  assert.match(events[1].message,/Outcome: Failure/);
});
