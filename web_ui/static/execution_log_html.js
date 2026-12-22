/* Standalone Test log export. The downloaded file needs no server or assets. */
(() => {
  'use strict';

  // Embedded verbatim in the exported document. All variable text enters the DOM as text.
  function openLog() {
    const dataElement = document.getElementById('log-data');
    const {caseName, taskName, raw, events} = JSON.parse(dataElement.textContent);
    dataElement.remove();
    const get = id => document.getElementById(id);
    const pageSize = 50;
    const lastPage = Math.max(1, Math.ceil(events.length / pageSize));
    let page = 1;
    let allExpanded = false;
    const exceptions = new Set();

    function element(tag, value) {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    }

    const displayStatus = value => value === 'BLOCK' ? 'Block' : value;
    const title = caseName || 'Test log';
    get('case-name').textContent = title;
    document.title = [title, taskName, 'Test log'].filter(Boolean).join(' · ');
    get('page').max = lastPage;
    get('page-count').textContent = '/ ' + lastPage;
    const taipeiTime = new Intl.DateTimeFormat('en-GB', {
      timeZone:'Asia/Taipei', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
    });

    function timeCell(stamp) {
      let value = stamp || '—';
      if (stamp) {
        const match = /[T ](\d\d:\d\d:\d\d)/.exec(stamp);
        if (match) {
          value = match[1];
          if (/(?:Z|[+-]\d\d:?\d\d)$/.test(stamp)) {
            const date = new Date(stamp.replace(' ', 'T').replace(',', '.'));
            if (!Number.isNaN(date.getTime())) value = taipeiTime.format(date);
          }
        }
      }
      const cell = element('td', value);
      if (stamp) cell.title = stamp;
      return cell;
    }

    function setExpanded(index, expanded) {
      if (expanded === allExpanded) exceptions.delete(index);
      else exceptions.add(index);
    }

    function eventRow(event, index) {
      const row = document.createElement('tr');
      row.dataset.kind = event.kind;
      row.dataset.index = index;
      row.append(timeCell(event.time), element('td', event.kind));
      const cell = document.createElement('td');
      const detail = document.createElement('details');
      const summary = element('summary', event.message || event.kind);
      if (event.status) {
        const badge = element('span', displayStatus(event.status));
        badge.className = 'status';
        badge.dataset.status = event.status;
        summary.append(' ', badge);
      }
      detail.append(summary);
      function renderEvidence() {
        const pre = detail.querySelector('pre');
        if (detail.open && !pre) detail.append(element('pre', raw.slice(event.start, event.end)));
        else if (!detail.open && pre) pre.remove();
      }
      detail.open = allExpanded !== exceptions.has(index);
      renderEvidence();
      detail.addEventListener('toggle', () => {
        if (!row.isConnected) return;
        setExpanded(index, detail.open);
        renderEvidence();
      });
      cell.append(detail);
      row.append(cell);
      return row;
    }

    function showPage(number) {
      page = Math.max(1, Math.min(lastPage, Math.trunc(number) || 1));
      get('page').value = page;
      get('prev').disabled = page === 1;
      get('next').disabled = page === lastPage;
      const start = (page - 1) * pageSize;
      const rows = events.slice(start, start + pageSize).map((event, i) => eventRow(event, start + i));
      get('events').replaceChildren(...rows);
    }

    function jump(index) {
      setExpanded(index, true);
      showPage(Math.floor(index / pageSize) + 1);
      const row = get('events').querySelector('[data-index="' + index + '"]');
      row.querySelector('summary').focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
    }

    const anomalySelect = get('anomalies');
    const optionsByStatus = new Map(['FAIL','C-PASS','BLOCK',...(events.some(e=>e.status==='ERROR')?['ERROR']:[])].map(status => {
      const group = document.createElement('optgroup');
      group.label = displayStatus(status);
      return [status, group];
    }));
    let lastResult = -1;
    events.forEach((event, index) => {
      if (event.kind === 'Result') lastResult = index;
      for (const status of new Set([event.status, ...(event.anomalies || [])])) {
        const group = optionsByStatus.get(status);
        if (!group) continue;
        const option = element('option', '#' + (index + 1) + ' · ' + (event.message || event.kind));
        option.value = index;
        group.append(option);
      }
    });
    anomalySelect.disabled = ![...optionsByStatus.values()].some(group => group.childElementCount);
    for (const group of optionsByStatus.values()) {
      if (!group.childElementCount) {
        const none = element('option', 'No events');
        none.disabled = true;
        group.disabled = true;
        group.append(none);
      }
      anomalySelect.append(group);
    }
    anomalySelect.onchange = () => {
      if (anomalySelect.value !== '') jump(Number(anomalySelect.value));
      anomalySelect.value = '';
    };
    get('result').disabled = lastResult < 0;
    get('result').onclick = () => jump(lastResult);
    get('prev').onclick = () => showPage(page - 1);
    get('next').onclick = () => showPage(page + 1);
    const pageInput = get('page');
    function enterPage() {
      if (pageInput.value === '') pageInput.value = page;
      else showPage(Number(pageInput.value));
    }
    pageInput.onchange = enterPage;
    pageInput.onkeydown = event => {
      if (event.key === 'Enter') { event.preventDefault(); enterPage(); }
    };
    for (const id of ['expand','collapse']) {
      get(id).disabled = !events.length;
      get(id).onclick = () => {
        allExpanded = id === 'expand';
        exceptions.clear();
        showPage(page);
      };
    }
    get('empty').hidden = Boolean(events.length);
    showPage(1);
  }

  const css = `
:root{color-scheme:light dark;--ground:#fff;--info-bg:#e9ecf1;--surface:#fff;--ink:#203448;--muted:#4e6475;--heading-ink:#1e3652;--action-ink:#456489;--time-ink:#5f7286;--line:#d7dfe8;--accent:#2358b8;--layer:#edf1f6}
@media(prefers-color-scheme:dark){:root{--ground:#15202d;--info-bg:var(--layer);--surface:#1b2939;--ink:#e8eff8;--heading-ink:var(--ink);--action-ink:var(--accent);--time-ink:var(--muted);--muted:#b1c0d2;--line:#3a4d64;--accent:#a6c5ff;--layer:#233448}}
*{box-sizing:border-box}body{margin:0;background:var(--ground);color:var(--ink);font:14px/1.5 "Segoe UI","Microsoft JhengHei",sans-serif}
main{max-width:1440px;margin:auto;padding:24px clamp(12px,3vw,44px) 40px}h1{color:var(--heading-ink);font-size:24px;line-height:1.3;margin:0 0 14px;overflow-wrap:anywhere}
nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}button,select,input{font:inherit;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:4px;min-height:32px;padding:3px 9px}button,select,summary{cursor:pointer}button:hover:not(:disabled),select:hover:not(:disabled){border-color:var(--accent)}:disabled{opacity:.5;cursor:default}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
label{display:inline-flex;align-items:center;gap:6px}input{width:6ch;box-sizing:content-box;padding:0 5px;text-align:center;font-variant-numeric:tabular-nums}select{width:13em;max-width:100%}
table{border:1px solid var(--line);border-spacing:0;table-layout:fixed;width:100%;background:var(--surface)}.time-col{width:88px}.kind-col{width:92px}td:first-child{white-space:nowrap}
th,td{text-align:left;padding:6px 10px;vertical-align:top;border-bottom:1px solid var(--line)}th{background:var(--info-bg);color:var(--muted);font-size:12px;letter-spacing:.02em}tr:last-child td{border-bottom:0}td:first-child,td:nth-child(2){font:12px/1.75 Consolas,ui-monospace,monospace;overflow-wrap:anywhere}td:first-child{color:var(--time-ink)}td:nth-child(2){color:var(--muted)}
button{color:var(--action-ink)}option{font-weight:500}
button,h1,th,strong,b,optgroup,tr[data-kind=Step] summary{font-weight:600}
tr[data-kind=Result] summary{font-weight:700}
summary,pre{overflow-wrap:anywhere}pre{white-space:pre-wrap;tab-size:4;background:var(--ground);padding:10px;margin:6px 0;border-left:2px solid var(--line);font:13px/1.5 Consolas,ui-monospace,monospace}
.status{display:inline-block;padding:0 6px;border-radius:9px;background:var(--layer);color:var(--ink);font-size:11px;font-weight:600;vertical-align:middle}
[data-status=ERROR],[data-status=FAIL]{color:#a32632;background:#fceef0}[data-status="C-PASS"]{color:#77520a;background:#fff4d9}[data-status=BLOCK]{color:#111;background:#e5e5e5}[data-status=PASS]{color:#176341;background:#eaf5ed}#empty{color:var(--muted)}
@media(max-width:600px){main{padding:12px 8px 24px}h1{font-size:20px}nav{gap:5px}.time-col{width:72px}.kind-col{width:82px}td,th{padding:5px 4px}}
`;

  function build({caseName, taskName, raw}) {
    const events = window.ExecutionLogEvents.parse(raw);
    const payload = JSON.stringify({caseName, taskName, raw, events}).replace(/</g, '\\u003c');
    // A nonce permits only the local renderer, while CSP also blocks remote requests.
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Test log</title><style>${css}</style></head><body><main><h1 id="case-name">Test log</h1>
<nav aria-label="Log navigation"><button id="prev" type="button">Previous</button>
<label>Page <input id="page" type="number" min="1" step="1" aria-label="Page number"><span id="page-count"></span></label>
<button id="next" type="button">Next</button><select id="anomalies" aria-label="Jump to anomaly"><option value="">Jump to anomaly</option></select>
<button id="result" type="button">Jump to result</button><button id="expand" type="button">Expand all</button><button id="collapse" type="button">Collapse all</button></nav>
<table aria-label="Test log events"><colgroup><col class="time-col"><col class="kind-col"><col></colgroup>
<thead><tr><th scope="col">Time</th><th scope="col">Type</th><th scope="col">Message</th></tr></thead><tbody id="events"></tbody></table><p id="empty" hidden>No log events.</p>
</main><script type="application/json" id="log-data">${payload}</script><script nonce="${nonce}">(${openLog.toString()})();</script></body></html>`;
  }

  window.ExecutionLogHtml = {build};
})();
