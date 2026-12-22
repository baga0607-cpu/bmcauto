'use strict';

// Offsets are UTF-16 indices into the original log, including CRLF and delimiters.
// The live reader keeps summaries only. Neither reader stores a second copy of a body.
globalThis.ExecutionLogEvents = (() => {
  const sectionRule = '='.repeat(72), httpRule = '-'.repeat(72), headerRule = '='.repeat(40);
  const lineLimit = 768, messageLimit = 220, liveCapacity = 256;
  const timestamp = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:[.,]\d+)?(?:Z|[+-]\d\d:?\d\d)?$/;
  const logLine = /^(\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:[.,]\d+)?(?:Z|[+-]\d\d:?\d\d)?) - (INFO|WARNING|ERROR) - (.*)$/;
  const statuses = new Map(Object.entries({
    PASS:'PASS', PASSED:'PASS', FAIL:'FAIL', FAILED:'FAIL', 'C-PASS':'C-PASS', CP:'C-PASS',
    BLOCK:'BLOCK', BLOCKED:'BLOCK', ERROR:'ERROR', SKIP:'SKIP', SKIPPED:'SKIP', STOPPED:'STOPPED',
    'NOT EXECUTED':'NOT EXECUTED', NOT_RUN:'SKIP', NOT_EVALUATED:'SKIP', NOT_RECORDED:'SKIP',
    INCOMPLETE:'INCOMPLETE', INTERRUPTED:'INTERRUPTED', PENDING:'PENDING', RUNNING:'RUNNING', COMPLETED:'COMPLETED', RECORDED:'COMPLETED'
  }));
  const abnormal = ['ERROR','FAIL','BLOCK','C-PASS','STOPPED','NOT EXECUTED','SKIP'];
  function compact(value) {
    const text = value.trim();
    return Array.from(text.length > messageLimit ? text.slice(0,messageLimit-1)+'…' : text).join('');
  }
  function block(kind,title,start) {
    return {kind,title:compact(title),start,time:'',phase:'heading',detail:'',status:'',counts:[]};
  }
  function projection(b,end) {
    const counts = b.counts.reduce((n,pair)=>n+pair[1],0) === b.total ? b.counts : [];
    const values = counts.length ? counts.map(pair=>pair[0]) : [b.status];
    const anomalies = abnormal.filter(s=>values.includes(s));
    const status = anomalies[0] || values[0] || '';
    const tally = counts.map(([s,n])=>s+' '+n).join(', ');
    // Copy small display strings so slices cannot pin a large incoming chunk in V8.
    const event = {time:Array.from(b.time).join(''),kind:b.kind,status,anomalies,start:b.start,end};
    // A log level can call for attention without changing the test judgement.
    if (b.level) event.level = b.level;
    if (b.kind === 'HTTP') event.http = {title:b.title,request:b.detail,code:b.httpCode};
    else event.message = [b.title,b.detail,tally].filter(Boolean).join(' · ');
    return event;
  }
  function formatHttp(event,previewOrigin) {
    if (!event.http) return event;
    const {http:{title,request,code},...row} = event;
    if (previewOrigin === undefined) {
      row.message = [title,request,code && 'HTTP '+code].filter(Boolean).join(' · ');
      return row;
    }
    let target = request;
    const absolute = /^(\S+) (https?:\/\/[^/?#\\\s]+)([^\\\s]*)$/i.exec(request);
    if (absolute && previewOrigin) {
      // Compare canonical origins, but display the recorded path and escaping verbatim.
      try {
        const authority = new URL(absolute[2]);
        if (authority.origin === previewOrigin && !authority.username && !authority.password) {
          const suffix = absolute[3];
          target = absolute[1]+' '+(suffix.startsWith('/') ? suffix : '/'+suffix);
        }
      } catch {} // Malformed targets retain their recorded text.
    }
    row.message = [title.slice('HTTP evidence '.length),target,code && '→ '+code].filter(Boolean).join(' ');
    return row;
  }
  function heading(text,start) {
    if (/^HTTP evidence #(?:\d+|[\w.:-]+\/EV\d+)$/.test(text)) return block('HTTP',text,start);
    if (text === 'Final result') return block('Result',text,start);
    if (text === 'Report step') return block('Step',text,start);
    const numbered = /^Step \d+ \| (Action|Command|Outcome|Checkpoint(?: [A-Z]+)?|Record)(?: \| |$)/.exec(text);
    const legacy = /^[SCR]\d+[a-z]? \| (Step|Checkpoint|Record)(?: \| |$)/.exec(text);
    const label = numbered?.[1] || legacy?.[1];
    const kind = label?.startsWith('Checkpoint') ? 'Checkpoint' :
      ['Action','Command','Step'].includes(label) ? 'Step' : label || 'Section';
    const b = block(kind,text,start);
    if (kind === 'Outcome') b.phase = 'fields';   // No separator before fields, including in older logs without Time.
    b.legacy = Boolean(legacy);
    return b;
  }
  function advance(state,text,start,emit) {
    function begin(next) {
      if (state.active) emit(projection(state.active,next.start));
      else next.start = 0;  // Include leading spacing from streamed blocks.
      state.active = next;
    }
    const previous = state.active;
    // Framed HTTP evidence owns every payload line through its closing rule.
    if (previous?.phase === 'http-body' && previous.framed) {
      if (text === httpRule) previous.phase = 'closed';
      return;
    }
    if (state.rule) {
      const rule = state.rule;
      state.rule = null;
      if ((rule.text === sectionRule && text && text !== sectionRule && text !== httpRule) ||
          (rule.text === httpRule && /^HTTP evidence #(?:\d+|[\w.:-]+\/EV\d+)$/.test(text))) {
        const next = heading(text,rule.start);
        next.framed = rule.text === httpRule;
        begin(next);
        return;
      }
      if (rule.text === headerRule && text === '=== End of Log ===') {
        begin(block('Header','End of log',rule.start));
        return;
      }
      if (!state.active) begin(block('Raw',rule.text,rule.start));
    }
    if (text === sectionRule || text === httpRule || text === headerRule) {
      if (text === httpRule && previous?.phase === 'await-fields') previous.phase = 'fields';
      state.rule = {text,start};
      return;
    }
    if (previous?.phase === 'http-body') return;  // Older unframed HTTP uses the next section rule.
    if (text === '=== Web UI Run Log ===') {
      begin(block('Header','Web UI Run Log',start));
      return;
    }
    if (text === '=== Current execution details ===' || text === '=== Retained HTTP / protocol evidence ===') {
      begin(block('Section',text.slice(4,-4),start));
      return;
    }
    const line = logLine.exec(text);
    if (line) {
      const [,time,level,message] = line;
      const kind = level === 'INFO' ? 'Info' : level === 'WARNING' ? 'Warning' : 'Error';
      const b = block(kind,message || level,start);
      b.time = compact(time);
      if (level !== 'INFO') b.level = level;
      b.phase = 'closed';
      begin(b);
      return;
    }
    const b = state.active;
    // Legacy check() output can directly follow a section, another check or
    // the closing rule of a framed HTTP exchange.
    if (b?.phase === 'inline-check' || (b?.kind === 'HTTP' && b.phase === 'closed') ||
        (b?.time && (b.kind === 'Section' || b.kind === 'Step'))) {
      const check = /^  (PASS|FAIL) \| (.+)$/.exec(text);
      if (check) {
        const child = block('Checkpoint',check[2],start);
        child.status = check[1];
        child.phase = 'inline-check';
        begin(child);
        return;
      }
    }
    if (!b || b.kind === 'Raw' || b.kind === 'Info' || b.phase === 'closed') {
      if (text.trim()) begin(block('Raw',text,start));
      return;
    }
    if (!b.time && text.startsWith('Time: ') && timestamp.test(text.slice(6))) {
      b.time = compact(text.slice(6));
      if (b.phase === 'heading') b.phase = 'await-fields';
      return;
    }
    if (b.kind === 'Header') {
      if (text.startsWith('TestCase: ')) b.detail = compact(text.slice(10));
      const stamp = /^Timestamp: (\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)$/.exec(text);
      if (stamp) b.time = stamp[1]+'-'+stamp[2]+'-'+stamp[3]+' '+stamp[4]+':'+stamp[5]+':'+stamp[6];
      return;
    }
    if (b.kind === 'HTTP') {
      if (!b.detail && text.startsWith('Request: ')) b.detail = compact(text.slice(9));
      const response = /^Response status: (\d{3})$/.exec(text);
      if (response) b.httpCode = response[1];
      if (/^Body \(.*\):$/.test(text)) b.phase = 'http-body';
      return;
    }
    if (b.kind === 'Checkpoint') {
      if (b.phase === 'heading' && /^Total observations: [1-9]\d*$/.test(text)) {
        b.total = Number(text.slice(20));
        b.phase = 'counts';
        return;
      }
      if (b.phase === 'counts') {
        const count = /^([\w -]+): ([1-9]\d*)$/.exec(text);
        const name = count && statuses.get(count[1].toUpperCase());
        if (name && !b.counts.some(pair=>pair[0]===name)) b.counts.push([name,Number(count[2])]);
        else b.phase = 'examples';
        return;
      }
      if (['counts','examples'].includes(b.phase)) return;
    }
    if (b.phase !== 'fields') return;
    if (b.kind === 'Result') {
      if (!b.status && text.startsWith('Result: ')) b.status = statuses.get(text.slice(8).toUpperCase()) || '';
      if (!b.detail && text.startsWith('Reason: ')) b.detail = compact(text.slice(8));
      return;
    }
    if (['Checkpoint','Outcome','Record'].includes(b.kind) || b.legacy) {
      if (text.startsWith('Status: ')) b.status = statuses.get(text.slice(8).toUpperCase()) || '';
      if (b.kind === 'Outcome' && text.startsWith('Outcome: ')) b.detail = compact(text);
      const field = b.legacy ? 'Status: ' : 'Judgement: ';
      if (text.startsWith(field)) b.status = statuses.get(text.slice(field.length).toUpperCase()) || '';
      if (!b.detail && text.startsWith('Reason: ')) b.detail = compact(text.slice(8));
    }
    if (b.title === 'Report step' && text.startsWith('Step: ')) b.detail = compact(text.slice(6));
  }
  function reader(capacity) {
    const history = [], state = {active:null,rule:null};
    let next = 0, offset = 0, lineStart = 0, prefix = '';
    function store(event) {
      if (history.length < capacity) history.push(event);
      else {history[next] = event; next = (next+1)%capacity;}
    }
    function append(chunk) {
      for (let i=0; i<chunk.length;) {
        const newline = chunk.indexOf('\n',i);
        const end = newline < 0 ? chunk.length : newline;
        const take = Math.min(lineLimit-prefix.length,end-i);
        if (take) prefix += chunk.slice(i,i+take);
        if (newline < 0) {
          if (take) prefix = Array.from(prefix).join('');
          break;
        }
        const lineEnd = offset+end+1;
        advance(state,prefix.replace(/\r$/,''),lineStart,store);
        prefix = '';
        lineStart = lineEnd;
        i = end+1;
      }
      offset += chunk.length;
    }
    function recent(limit=capacity,previewOrigin) {
      const snapshot = {...state,active:state.active && {...state.active,counts:state.active.counts.slice()}};
      const tail = [];
      if (lineStart < offset) advance(snapshot,prefix.replace(/\r$/,''),lineStart,event=>tail.push(event));
      if (snapshot.active) tail.push(projection(snapshot.active,offset));
      else if (offset) tail.push(projection(block('Raw',snapshot.rule?.text || '',0),offset));
      const count = Math.min(Math.max(0,Math.floor(limit)),history.length+tail.length,capacity);
      const result = [];
      for (let i=history.length+tail.length-count;i<history.length;i++) result.push(history[(next+i)%history.length]);
      return result.concat(tail.slice(Math.max(0,tail.length-count))).map(event=>formatHttp(event,previewOrigin));
    }
    return {append,recent};
  }
  function parse(raw) {
    const stream = reader(Infinity);
    stream.append(raw);
    return stream.recent();
  }
  return {parse,createStream:()=>reader(liveCapacity)};
})();
