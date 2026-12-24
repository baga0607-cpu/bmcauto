'use strict';

// Resolve a recorded failure to exact spans in one HTTP block. Offsets are
// half-open UTF-16 ranges relative to the block, never to a reformatted copy.
globalThis.LogEvidence = (() => {
  function locations(block, headers) {
    const head = block.split(/^Body \(.*\):\r?$/m, 1)[0];
    const match = /^Response headers:\r?\n(\{\r?\n[\s\S]*?^\})(?=\r?$)/m.exec(head);
    if (!match || !Array.isArray(headers)) return [];
    const json = match[1], base = match.index + match[0].length - json.length;
    const expected = Object.create(null);
    for (const pair of headers) {
      if (!Array.isArray(pair) || pair.length !== 2 || pair.some(v=>typeof v !== 'string')) return [];
      (expected[pair[0]] ??= []).push(pair[1]);
    }
    // Verify the decoded header block against the acknowledged response before
    // matching any token. Body prose cannot create a second header section.
    let parsed;
    try { parsed = JSON.parse(json); } catch { return []; }
    if (JSON.stringify(parsed) !== JSON.stringify(expected) ||
        JSON.stringify(parsed,null,2) !== json.replaceAll('\r\n','\n')) return [];
    const found = new Map();
    let cursor = 0;
    for (const [field, values] of Object.entries(parsed)) {
      const name = JSON.stringify(field);
      const start = json.indexOf(name, cursor);
      if (start < 0) return [];
      cursor = start + name.length;
      for (const [index, value] of values.entries()) {
        const literal = JSON.stringify(value);
        const pos = json.indexOf(literal, cursor);
        if (pos < 0) return [];
        cursor = pos + literal.length;
        // Quoted strings and angle-bracketed references are opaque. This is
        // token location only; no protocol rule here decides pass or failure.
        const syntax = /"(?:\\.|[^"\\])*"|<[^>]*>|(?:^|[;,])\s*([!#$%&'*+.^_\x60|~\w-]+)\s*=\s*([^\s,;"<>]+)(?=\s*(?:[,;]|$))/g;
        for (const part of value.matchAll(syntax)) {
          const [,attribute,actual] = part;
          if (!attribute || actual.includes('[redacted]')) continue;
          const from = part.index + part[0].search(/[^\s,;]/);
          const text = value.slice(from, part.index + part[0].length);
          const a = base + pos + JSON.stringify(value.slice(0,from)).length - 1;
          if (block.slice(a,a+text.length) !== text) continue;
          const key = JSON.stringify([field.toLowerCase(),attribute,actual]);
          if (!found.has(key)) found.set(key,{field,attribute,actual,hits:[]});
          found.get(key).hits.push({index:index+1,range:[a,a+text.length]});
        }
      }
    }
    return [...found.values()];
  }

  function records(value) {
    const pending = [value], result = [];
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== 'object') continue;
      if (!Array.isArray(item)) result.push(item);
      for (const v of Object.values(item)) if (v && typeof v === 'object') pending.push(v);
    }
    return result;
  }

  function spans(block, headers, failures) {
    if (!failures.length) return [];
    const tokens = locations(block,headers), ranges = new Map();
    for (const obs of failures) {
      if (obs.judgement !== 'FAIL' || obs.evidence_ids?.length !== 1) continue;
      if (obs.actual?.evidence_id && obs.actual.evidence_id !== obs.evidence_ids[0]) continue;
      const rows = records(obs.actual);
      for (const {field,attribute,actual,hits} of tokens) {
        const matches = rows.filter(row=>{
          const values = Object.values(row);
          return values.includes(attribute) && values.includes(actual) && values.some(path=>{
            if (typeof path !== 'string' || path === attribute || path === actual) return false;
            const parts = path.split(/[./\[\]#]+/).filter(Boolean);
            return parts.length >= 2 && parts[0].toLowerCase() === field.toLowerCase() && parts.at(-1) === attribute;
          });
        });
        if (!matches.length) continue;
        // An explicit one-based header index can disambiguate repeated values.
        // Otherwise require complete multiplicity, never just the first hit.
        const indexed = matches.every(m=>Number.isInteger(m.header_index));
        const chosen = indexed ? hits.filter(h=>matches.some(m=>m.header_index===h.index)) : hits;
        if (chosen.length !== matches.length || (indexed && chosen.some(h=>
          matches.filter(m=>m.header_index===h.index).length !== chosen.filter(c=>c.index===h.index).length))) continue;
        for (const {range} of chosen) ranges.set(range.join(','),range);
      }
    }
    const sorted = [...ranges.values()].sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
    return sorted.filter(([a,b],i)=>!(sorted[i-1]?.[1]>a || sorted[i+1]?.[0]<b));
  }
  return {spans};
})();
