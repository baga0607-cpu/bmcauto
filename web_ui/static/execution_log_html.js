// The online reader and single-file export use the same DOM, styles and navigation.
(() => {
  'use strict';

  const markup = `<main><header class="log-head"><h1 id="case-name">Test log</h1>
<nav aria-label="Log navigation"><div class="pager"><button id="prev" type="button">Previous</button>
<label>Page <input id="page" type="number" min="1" step="1" aria-label="Page number"><span id="page-count"></span></label>
<button id="next" type="button">Next</button></div><button id="hide-http" type="button" aria-pressed="false">Hide HTTP</button><button id="collapse" type="button" title="Collapse all events on every page">Collapse all</button><select id="anomalies" aria-label="Jump to anomaly"><option value="">Jump to anomaly</option></select>
<button id="result" type="button" class="verdict-button status"><span class="jump-caption">Jump to result</span></button></nav></header>
<table aria-label="Test log events"><colgroup><col class="time-col"><col class="kind-col"><col></colgroup>
<thead><tr><th scope="col" title="Asia/Taipei (UTC+8)">Time</th><th scope="col">Type</th><th scope="col">Message</th></tr></thead><tbody id="events"></tbody></table><p id="empty" hidden>No log events.</p>
</main>`;
  const css = String.raw`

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
.ob-common{display:flex;flex-wrap:wrap;gap:4px 22px;margin:1px 0 9px;color:var(--ink)}
.ob-common b,.ob-shared{color:var(--muted);font-weight:500}
.ob-common b{margin-right:7px}
.ob-shared{font:12px Consolas,monospace}
.ob-grid{border:0;border-spacing:0;font-size:13px;line-height:1.35}
.ob-grid th,.ob-grid td{padding:6px 8px;overflow-wrap:anywhere;vertical-align:middle}
.ob-grid th{position:sticky;top:42px;z-index:1;background:var(--surface);border-top:1px solid var(--line);box-shadow:inset 0 -1px var(--line);border-bottom:0;color:var(--heading-ink)}
.ob-grid td:first-child{white-space:normal}
.ob-grid .observation .time,.ob-grid .observation .ev{font:12px/1.4 Consolas,monospace;color:var(--time-ink)}
.ob-grid .observation .id{font:12px/1.4 Consolas,monospace}
.ob-grid td.value-field[rowspan]:not([rowspan="1"]){vertical-align:top;background:var(--surface);border-inline-end:1px solid var(--line)}
.ob-grid .value-field[rowspan]:not([rowspan="1"]){border-inline-start:1px solid var(--line)}
.ob-grid button.ob-id{color:var(--accent);padding:0;min-height:0;border:0;background:transparent;font-weight:600;font-size:12px}
.ob-grid .ob-id:hover,.ob-grid .selected .ob-id{text-decoration:underline}
.ob-grid .observation:hover td,.ob-grid .selected td{background:var(--info-bg)}
.ob-grid .ob-group td{font:13px/1.5 "Segoe UI",sans-serif;background:var(--info-bg);color:var(--heading-ink);padding-block:6px}
.ob-group span{color:var(--muted);margin-right:9px}
.ob-group b{font:600 12px Consolas,monospace;margin-right:16px}
.ob-grid .ob-detail td{font:13px/1.5 "Segoe UI",sans-serif;color:var(--ink);padding:8px 14px 12px;border-left:2px solid var(--accent);background:var(--ground)}
.ob-full .obs-title{border:0;padding-top:0}
.checkpoint .obs-bar{z-index:3}
@media(max-width:970px){.obs-body:has(.ob-grid){overflow:auto}.ob-grid{min-width:870px}.ob-grid th{top:0}}
.obs-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;position:sticky;top:0;z-index:1;background:var(--info-bg);padding:7px 10px;margin:3px 0 0}
.obs-controls:not([hidden]){display:flex;gap:6px;align-items:center;margin-left:auto;max-width:100%}
.obs-bar .range{font-weight:600;color:var(--heading-ink);white-space:pre;font-variant-numeric:tabular-nums}
.obs-bar select,.obs-bar button{font-size:13px;height:28px;min-height:28px}
.obs-bar .obs-pages{width:225px;min-width:0}
.obs-bar .obs-filter{width:auto}
.obs-bar button{font-size:18px;line-height:1;padding:0 10px}
.obs-title .status{margin-left:12px;font:600 11px/1.7 "Segoe UI",sans-serif}
.observation{margin-bottom:12px}
.observation:last-child{margin-bottom:0}
mark,.hint{background:#ffe0e3;color:#a1192c}
.hint{display:inline-block;padding:0 7px;font-weight:600;font-size:12px;line-height:19px;border-radius:4px;margin:0 5px;vertical-align:middle}
.checkpoint{margin:9px 0 5px 12px;padding:3px 15px 12px;background:var(--ground);border-left:2px solid var(--line);font-size:13px;overflow-wrap:anywhere}
.meta,.bar{display:flex;gap:8px 24px;align-items:center;flex-wrap:wrap;color:var(--muted);padding:7px 0}
.meta b{color:var(--ink);margin-left:3px}
.group-title{padding:10px 0 0;border-top:1px solid var(--line);font-weight:600;margin-top:12px}
.obs-title{font:600 13px/1.6 Consolas,monospace;color:var(--heading-ink);padding:8px 0 5px;border-top:1px solid var(--line)}
.pair{display:grid;grid-template-columns:108px minmax(0,1fr);gap:12px;padding:4px 0;align-items:start}
.key{font-weight:500;color:var(--muted)}
.val,.entry{font:13px/1.5 Consolas,monospace;white-space:pre-wrap}
.entry{font:13px/1.45 "Segoe UI",sans-serif}
.nested>.pair:first-child{padding-top:0}
.nested .pair{grid-template-columns:95px minmax(0,1fr)}
.nested>.pair:has(>.collection),.pair:has(>.nested),.pair:has(>.collection){display:block}
.pair:has(>.nested)>.key{font-weight:600;padding:5px 0;color:var(--heading-ink)}
.pair:has(>.collection)>.key{float:left;padding-top:5px;margin-right:14px;font-weight:600;color:var(--heading-ink)}
.nested{padding-left:16px}
.bar{gap:7px;padding:0;min-height:30px}
.bar span{margin-right:auto;font-variant-numeric:tabular-nums}
.bar button{font-size:18px;padding:0 9px;min-height:25px;line-height:1.2}
.collection>.pair{display:grid;grid-template-columns:104px 1fr}
.part{clear:both;margin-top:6px}
.grid{display:grid;border-bottom:1px solid var(--line)}
.grid>div{border-top:1px solid var(--line);padding:6px 8px}
.index,.col{font-size:12px;color:var(--muted)}
.col{font-weight:600;background:var(--info-bg)}
.checkpoint .status{justify-self:start}
@media(prefers-color-scheme:dark){mark,.hint{background:#672732;color:#ffe1e4}}
@media(max-width:880px){.checkpoint{margin-left:0;padding-inline:7px}.part{overflow:auto}.grid{min-width:560px}.nested{padding-left:0}.pair,.nested .pair{grid-template-columns:80px minmax(0,1fr);gap:7px}}

#hide-http[aria-pressed=true]{background:var(--info-bg);border-color:var(--accent);color:var(--accent)}
#hide-http[aria-pressed=true]::before{content:'✓ ';font-weight:600}
#events tr[data-kind=HTTP] summary{white-space:pre-wrap}
.hint,.ev-go{border:0;min-height:0}
button.hint{padding:1px 7px;line-height:18px;font-weight:600}
.ev-go{display:inline-block;background:none;font:600 12px/1.5 Consolas,monospace;color:var(--accent);padding:0;justify-self:start}
.ev-go:hover,.hint:hover{text-decoration:underline}
.ob-group .ev-go,.ob-group select{margin-right:14px}
.ev-picker{width:231px;max-width:100%;font-size:13px;min-height:26px;justify-self:start}
.ob-grid .ev-picker{width:100%}
.ob-grid .ob-group td{position:sticky;top:calc(var(--bar-height,42px) + var(--head-height,29px));z-index:1;background:var(--layer);box-shadow:0 1px var(--line)}
.ob-grid th{top:var(--bar-height,42px);z-index:2}
.obs-bar .cp-label{font-size:13px;color:var(--heading-ink);white-space:nowrap}
.ev-back{float:right;font-size:13px;padding:3px 10px;min-height:26px;margin-left:16px}
details[open]>summary:has(.ev-back){position:sticky;top:0;z-index:5;background:var(--info-bg);padding:7px 10px;display:flow-root;box-shadow:0 1px var(--line)}
#events .ob-detail .pair>.ev-picker{width:231px}
@media(max-width:970px){.obs-body:has(.ob-grid){max-height:65vh;overflow:auto}.ob-grid th{top:0}.ob-grid .ob-group td{top:var(--head-height,29px)}}

@media(max-width:600px){main{padding:12px 8px 24px}h1{font-size:20px}nav{gap:5px}.time-col{width:72px}.kind-col{width:82px}td,th{padding:5px 4px}}

.ob-grid.grouped .observation td.value-field{line-height:1.42}
.ob-grid.grouped .value-field.merged{vertical-align:top;background:color-mix(in srgb,var(--layer) 36%,var(--surface));border-inline-start:1px solid var(--line);border-inline-end:0;box-shadow:inset -1px 0 var(--line)}
.ob-grid.grouped .merged + .merged{border-inline-start:0}
.ob-grid.grouped .merged>span{display:block;position:sticky;top:calc(var(--bar-height,42px) + var(--head-height,29px) + var(--ev-height,33px) + 6px);font-weight:500}
.ob-grid.grouped .ob-group td{background:var(--layer);white-space:normal}
.ob-grid.grouped .observation .value-field[hidden]{display:none}
@media(max-width:970px){.ob-grid.grouped .merged>span{top:calc(var(--head-height,29px) + var(--ev-height,33px) + 6px)}}

main>table .time-col{width:114px}
#events>tr>td.event-clock{font:12px/1.75 Consolas,monospace;white-space:nowrap;color:var(--time-ink)}
.event-clock time,.timing time{cursor:help}
.event-clock small{font:11px "Segoe UI",sans-serif;margin-left:6px;color:var(--muted)}
.timing{display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;margin:8px 0 6px 12px;padding:7px 12px;background:var(--layer);border-left:2px solid var(--accent);color:var(--muted);font-size:12px}
.timing span{white-space:nowrap;display:inline-flex;align-items:baseline;gap:8px}
.timing time,.timing b{font:600 12px/1.6 Consolas,monospace;color:var(--heading-ink)}
.timing.history{margin-top:0;background:var(--surface);border-color:var(--line)}
.timed>pre{margin:4px 0 8px 12px}
.timed>.checkpoint{margin-top:4px}
@media(max-width:600px){main>table .time-col{width:98px}.timing,.timed>pre{margin-left:0}.timing{gap:4px 14px;padding:6px 8px}}
:root{--accent:#004280;--action-ink:#004280;--heading-ink:#102a43;--line:#d3e0eb;--info-bg:#e4f0f9;--selected:#c6e1f5;--layer:#f2f8fc;--sub:#49657d;--nav-h:56px;--fixed:90px;--solid:#004280;--bar-btn:#aac4da;--sticky:var(--fixed);--mark-bg:#ffebeb;--mark-ink:#aa2130}
@media(prefers-color-scheme:dark){:root{--accent:#a7d5ff;--action-ink:var(--accent);--heading-ink:#ebf4ff;--line:#3a5269;--info-bg:#233e57;--selected:#294e70;--layer:#203448;--sub:#b1c8da;--bar-btn:#486884;--mark-bg:#542d38;--mark-ink:#ffb3bb;--solid:#00335f}}
html{scroll-padding-top:var(--fixed);scrollbar-gutter:stable}
main{padding-top:19px}h1{font-size:22px;line-height:1.33;margin:0;letter-spacing:-.35px}
nav{position:sticky;z-index:30;top:0;background:var(--surface);padding:12px 0;gap:8px;margin:0}
nav .pager{display:flex;gap:8px;align-items:center;flex-wrap:nowrap}
nav :is(button,input,select),.obs-bar :is(button,select){background:var(--surface);color:var(--action-ink);border-color:var(--bar-btn);font-weight:600}
nav label{color:var(--sub);font-variant-numeric:tabular-nums}
nav input{text-align:center;max-width:52px;color:var(--ink)}
nav :is(button,select){padding-inline:12px}nav select{width:15em;max-width:100%;text-overflow:ellipsis}
nav button:disabled,.obs-bar button:disabled{background:var(--layer);color:var(--muted);border-color:var(--line);opacity:.64}
#hide-http[aria-pressed=true]{background:var(--selected);border-color:var(--accent);color:var(--action-ink)}
#result{display:inline-flex;align-items:center;gap:9px;padding:3px 4px 3px 11px;margin-left:auto}
#result .status{font-size:13px;min-width:78px}
nav button:enabled:is(:hover,:focus-visible),.obs-bar button:enabled:is(:hover,:focus-visible),#hide-http[aria-pressed=true]:is(:hover,:focus-visible),.ev-back:is(:hover,:focus-visible){background:var(--solid);border-color:var(--solid);color:white;outline-color:#a7d5ff}
main>table{border-top:0}main>table>thead th{background:var(--solid);color:#fff;position:sticky;z-index:25;top:var(--nav-h);border:0;padding-block:7px;font-size:13px;font-weight:600;letter-spacing:.02em}
#events>tr>td{padding-block:6px}
#events>tr>td:nth-child(2){color:var(--sub)}
#events>tr>td:nth-child(3){padding:0}
#events>tr>td:nth-child(3)>details>summary{display:flex;align-items:baseline;gap:9px;list-style:none;padding:6px 11px 6px 6px;min-height:33px}
#events>tr summary::-webkit-details-marker{display:none}
#events>tr summary:before{display:block;content:'';width:6px;height:6px;flex:none;border-right:1.8px solid var(--accent);border-bottom:1.8px solid var(--accent);transform:rotate(-45deg) translateY(-1px);align-self:flex-start;margin:7px 3px 0 1px}
#events>tr details[open]>summary:before{transform:rotate(45deg);margin-top:5px}
#events .event-title{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
#events .judges{display:inline-flex;gap:7px;flex-wrap:wrap;align-items:center;justify-content:flex-end;align-self:flex-start;flex:none}
#events .judge-count{font-weight:600;font-size:12px;color:var(--sub);font-variant-numeric:tabular-nums}
#events .hint{flex:none;align-self:center;margin:0;line-height:20px;background:var(--mark-bg);color:var(--mark-ink)}
#events .hint:hover{outline:1px solid currentColor}
#events .ev-back{order:2;white-space:nowrap;border-color:var(--bar-btn);margin:0}
#events>tr:not([data-alert]):hover>td:not(:last-child),#events>tr:not([data-alert]) summary:hover{background:var(--layer)}
#events>tr[data-alert]>td:not(:last-child){background:linear-gradient(var(--wash) 0 var(--row-h),var(--surface) var(--row-h))}
#events>tr[data-alert]>td:first-child{box-shadow:inset 4px 0 var(--edge)}
#events>tr[data-alert] summary{background:var(--wash);font-weight:600}
#events>tr[data-kind=Result]>td{border-top:2px solid var(--edge,var(--accent))}
#events>tr[data-kind=Result] .status{font-size:13px}
#events>tr[data-kind=Step] summary{color:var(--heading-ink)}
#events details[open]>summary:has(.ev-back){top:var(--fixed);background:var(--info-bg);z-index:12}
#events .obs-bar{top:var(--fixed);z-index:9}
#events .ob-grid th{top:calc(var(--sticky) + var(--bar-height,42px));z-index:8;background:var(--surface)}
#events .ob-grid .ob-group td{top:calc(var(--sticky) + var(--bar-height,42px) + var(--head-height,29px));z-index:7}
#events .ob-grid.grouped .merged>span{top:calc(var(--sticky) + var(--bar-height,42px) + var(--head-height,29px) + var(--ev-height,33px) + 6px)}
#events .ob-grid .result{white-space:nowrap;padding-inline:4px;text-align:center}
#events .ob-grid .status{font-size:12px;padding:3px 6px;gap:3px}
#events .ob-grid .observation:is([data-judgement=FAIL],[data-judgement="C-PASS"]) td{background:color-mix(in srgb,var(--wash) 62%,var(--surface))}
#events .ob-grid .observation.selected td{background:var(--selected)}
#events .ob-grid .observation:hover td{background:var(--layer)}
#events .ob-grid .observation:is([data-judgement=FAIL],[data-judgement="C-PASS"]) td:first-child{box-shadow:inset 3px 0 var(--edge)}
#events .ob-grid .observation td:first-child{padding-left:9px}
#events .ob-grid .observation td.time{padding-inline:7px 2px}
#events .ob-grid .ob-detail{background:var(--layer)}
@media(max-width:970px){#events .obs-body:has(.ob-grid){--sticky:0px;--bar-height:0px;max-height:calc(92dvh - var(--fixed) - 90px)}}
@media(max-width:800px){nav{gap:6px;padding:7px 0}nav select{width:13em}nav :is(button,select){padding-inline:7px}#events>tr>td:nth-child(3)>details>summary{flex-wrap:wrap}#events .event-title{flex:1 1 58%}#events .judges,#events .hint{margin-left:auto}}
@media(max-width:620px){main{padding-inline:6px}h1{font-size:18px}nav{font-size:12px}nav :is(button,input,select){min-height:28px}nav .pager{gap:4px}nav select{width:calc(100% - 181px)}#result{font-size:12px;gap:4px;padding-left:5px}#result .status{font-size:11px;min-width:0}main>table .time-col{width:89px}main>table .kind-col{width:76px}#events>tr>td:nth-child(2){font-size:11px;overflow-wrap:anywhere}#events>tr>td.event-clock{font-size:11px}#events .judges{flex-shrink:1}#events .ev-back{white-space:normal}#events .obs-bar{padding:5px;gap:4px}#events .obs-bar .obs-pages{width:120px}#events .obs-bar .obs-controls{gap:2px;max-width:100%}#events .obs-bar select{min-width:0}}
@media print{nav{display:none}main>table>thead th,#events .obs-bar,#events .ob-grid th,#events .ob-grid .ob-group td,#events .ob-grid.grouped .merged>span{position:static}}
main{padding-top:0}
.log-head{position:sticky;top:0;z-index:32;padding-top:19px;background:var(--surface);overflow-anchor:none}
#case-name{white-space:normal;overflow-wrap:anywhere;line-height:1.32}
.log-head nav{position:static;padding-top:12px}
html{overflow-anchor:none}
main>table>thead th{top:var(--nav-h)}
#result.verdict-button.status[data-status]{height:34px;padding:4px 12px;margin-left:auto;font-size:13px}
#result .jump-caption{border-right:1px solid currentColor;padding-right:10px;margin-right:3px;font-weight:500}
#result.verdict-button.status[data-status] .status{background:transparent;min-width:0;box-shadow:none;color:inherit;padding:0;gap:5px}
#result.verdict-button.status[data-status]:hover .status:not(.bmc-verdict) svg{color:currentColor}
@media(max-width:800px){.log-head{padding-top:10px}.log-head nav{padding-top:8px}}
@media(max-width:620px){#result.verdict-button.status[data-status]{font-size:12px;padding:3px 6px;height:30px;min-width:0;gap:3px}#result .jump-caption{padding-right:5px}#result.verdict-button.status[data-status] .status{gap:2px;font-size:11px}.log-head{padding-top:7px}.log-head nav{padding-top:6px}}
@media print{.log-head{position:static}}
[data-status=SKIP],[data-status=NR],[data-status=STOPPED],[data-status=INTERRUPTED],[data-alert=SKIP],[data-alert=NR],[data-alert=STOPPED],[data-alert=INTERRUPTED],[data-judgement=SKIP],[data-judgement=NR],[data-judgement=STOPPED],[data-judgement=INTERRUPTED]{--tone:#465b70;--fill:#e8eef4;--wash:#f1f5f9;--edge:#63788d}
[data-status=RUNNING],[data-alert=RUNNING],[data-judgement=RUNNING]{--tone:#004280;--fill:#e4f0f9;--edge:#004280}
.status:not(.bmc-verdict)[data-status]{display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;font:700 12px/1.3 "Segoe UI",sans-serif;letter-spacing:.02em;background:var(--fill,#edf1f6);color:var(--tone,#465a70);padding:4px 9px;border-radius:4px;vertical-align:middle;font-variant-numeric:tabular-nums}
.status:not(.bmc-verdict) svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2.35;stroke-linecap:round;stroke-linejoin:round;flex:none}
.status[data-status=COMPLETED]{font-size:11px;background:none;color:var(--muted,#53697c);font-weight:600;letter-spacing:.03em;padding:0}
.status[data-status=SKIP]{font-weight:600}

.status:not(.bmc-verdict) svg{color:var(--edge,currentColor);stroke-width:2.5}
@media(prefers-color-scheme:dark){
[data-status=SKIP],[data-status=NR],[data-status=STOPPED],[data-status=INTERRUPTED],[data-alert=SKIP],[data-alert=NR],[data-alert=STOPPED],[data-alert=INTERRUPTED],[data-judgement=SKIP],[data-judgement=NR],[data-judgement=STOPPED],[data-judgement=INTERRUPTED]{--fill:#374a5d;--tone:#ebf2f9;--wash:#303945;--edge:#bac8d7}
[data-status=RUNNING],[data-alert=RUNNING],[data-judgement=RUNNING]{--tone:#c5e4ff;--fill:#22456a;--edge:#c5e4ff}
}
@media(min-width:741px) and (max-width:990px){nav{gap:6px;font-size:13px}nav :is(button,select){padding-inline:7px}nav #anomalies{width:auto;min-width:110px;flex:1;max-width:175px}nav .pager{gap:5px}#result.verdict-button.status[data-status]{padding-inline:6px}}
@media(max-width:620px){nav #anomalies{width:calc(100% - 184px);min-width:115px}nav .pager{gap:3px}nav .pager label{gap:3px}nav input#page{width:43px;padding-inline:3px}nav button{padding-inline:5px}}
#empty{color:var(--muted)}
[data-bmc-verdict]{--wash:var(--j-wash);--tone:var(--j-text);--fill:var(--j-fill);--edge:var(--j-icon)}
#events>tr summary.plain{display:flex;gap:9px;padding:6px 11px 6px 6px;cursor:default}
#events>tr summary.plain:before{visibility:hidden}
#export{background:var(--solid);color:white}
nav #anomalies{max-width:100%}
#events>tr>td.event-clock time{white-space:normal;display:inline-block}
.cross-day .event-clock time{max-width:100%}
#events>tr>td.event-clock small{display:inline-block}
@media(max-width:740px){
  #events>tr summary.plain{flex-wrap:wrap}
  #events .obs-body{max-width:100%}
  #events .obs-bar .range{white-space:normal;overflow-wrap:anywhere;min-width:0}
  #events .ev-picker{max-width:100%}
}
#case-name small{color:var(--muted);font-size:14px}
`;

  // This function travels with an exported log. Keep all dependencies explicit.
  function openLog(judgement, model, onExport) {
    const {
      caseName,
      taskName,
      raw,
      events,
      marks,
      structured,
      evidence,
      facts,
      phase
    } = model;
    const phases = new Map(facts.filter(f => f.type === 'command').map(f => [f.position, f]));
    for (const e of events) {
      e.clock ??= {
        source: 'Log time',
        rawTime: e.time,
        notes: [],
        moments: []
      };
    }
    const get = id => document.getElementById(id);
    const pageSize = 50;
    let lastPage = Math.max(1, Math.ceil(events.length / pageSize));
    let page = 1;
    const exceptions = new Set();
    function element(tag, value) {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    }
    const displayStatus = value => value === 'BLOCK' ? 'Block' : value === 'ERROR' ? 'Error' : value;
    const title = caseName || 'Test log';
    get('case-name').textContent = title;
    if (model.limitations?.length) {
      const note = element('small', ' · Partial record');
      note.title = model.limitations.map(item => item.replaceAll('_', ' ')).join(', ');
      get('case-name').append(note);
    }
    if (phase && phase !== 'Saved') get('case-name').append(element('small', ' · ' + phase + ' snapshot'));
    if (onExport) {
      const button = element('button', 'Export Log');
      button.id = 'export';
      button.disabled = !events.length && !raw && !facts.length;
      button.onclick = onExport;
      document.querySelector('nav').append(button);
    }
    document.title = [title, taskName, 'Test log'].filter(Boolean).join(' · ');
    get('page').max = lastPage;
    get('page-count').textContent = '/ ' + lastPage;
    const fmt = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    function localTime(stamp) {
      if (!stamp) return '';
      if (!/^\d{4}-\d\d-\d\d[ T]/.test(stamp)) return stamp;
      const hasZone = /(Z|[+-]\d\d:?\d\d)$/.test(stamp);
      if (hasZone && !Number.isFinite(Date.parse(stamp))) return '';
      const full = hasZone ? fmt.format(new Date(stamp)) : stamp.slice(0, 19).replace('T', ' ');
      const ms = /[.,](\d+)/.exec(stamp);
      return full + (ms ? '.' + ms[1].slice(0, 3) : '');
    }
    const multipleDays = new Set(events.filter(e => /^\d{4}-/.test(e.time)).map(e => localTime(e.time).slice(0, 10))).size > 1;
    if (multipleDays) document.querySelector('main>table').classList.add('cross-day');
    function momentTag(stamp, name, event) {
      const full = localTime(stamp);
      const t = element('time', full ? multipleDays || full.length < 11 ? full : full.slice(11) : '—');
      if (stamp) {
        t.dateTime = stamp.replace(' ', 'T');
        t.title = name + ' · ' + full + ' UTC+08:00\nSource  ' + stamp + (event?.clock.rawTime && event.clock.rawTime !== stamp ? '\nLog  ' + event.clock.rawTime : '');
      }
      return t;
    }
    function timeCell(event) {
      const cell = element('td', '');
      cell.className = 'event-clock';
      const tag = momentTag(event.time, event.clock.source, event);
      cell.append(tag);
      cell.title = event.time || tag.title;
      if (event.clock.source === 'Log time (seconds)') cell.append(element('small', 'Log'));
      return cell;
    }
    function timedBlock(event, index) {
      const data = event.clock,
        container = element('div', '');
      container.className = 'timed';
      function line(items, history) {
        const box = element('div', '');
        box.className = 'timing' + (history ? ' history' : '');
        for (const [name, stamp] of items) {
          const pair = element('span', name);
          pair.append(momentTag(stamp, name, event));
          box.append(pair);
        }
        if (data.durationMs != null && !history) {
          const diff = data.durationMs;
          const waiting = data.notes.some(x => x[0] === 'Input requested' || x[0] === 'Interruption');
          if (diff >= 0) {
            const pair = element('span', waiting ? 'Elapsed (incl. wait)' : 'Duration');
            const duration = element('b', (diff / 1000).toFixed(3) + ' s');
            pair.append(duration);
            box.append(pair);
          }
        }
        if (box.childElementCount) container.append(box);
      }
      line(data.moments, false);
      if (data.notes.length) line(data.notes, true);
      const content = displayBlock(event, index);
      container.append(content);
      return container;
    }
    function setExpanded(index, expanded) {
      if (expanded) exceptions.add(index);else exceptions.delete(index);
    }
    const byEvidence = new Map(Object.entries(evidence)),
      referenceAt = new Map(),
      summaryFor = new Map(),
      observedPages = new Map();
    const ids = events.map((e, i) => i),
      withoutHttp = ids.filter(i => events[i].kind !== 'HTTP');
    for (const [i, e] of events.entries()) {
      if (e.kind !== 'HTTP') continue;
      const chunk = raw.slice(e.start, e.end),
        ref = e.evidenceId || /^HTTP evidence #([^\r\n]+)/m.exec(chunk)?.[1];
      const error = e.command?.error;
      const reason = typeof error === 'string' ? error : error?.message || error?.kind;
      if (!ref) {
        if (reason) summaryFor.set(i, e.message + ' · ' + reason);
        continue;
      }
      referenceAt.set(i, ref);
      const request = /^Request: (.+)$/m.exec(chunk)?.[1],
        code = /^Response status: (\d{3})$/m.exec(chunk)?.[1];
      summaryFor.set(i, [ref.split('/').at(-1), request || e.message, reason || (code ? 'HTTP ' + code : '')].filter(Boolean).join('   '));
    }
    function cpOf(e) {
      return structured.byLabel[e.checkpoint];
    }
    function caption(e, i) {
      if (e.kind === 'HTTP') return summaryFor.get(i) || e.message;
      if (e.kind === 'Result' && e.message === 'Final result · ' + e.status) return 'Final result';
      if (e.kind !== 'Checkpoint') return e.message || e.kind;
      const cp = cpOf(e);
      if (!cp) return e.message;
      const summary = e.message.replace(/ · (?:PASS|C-PASS|FAIL) \d+(?:, (?:PASS|C-PASS|FAIL) \d+)*$/, '');
      return e.start == null ? 'Step ' + e.step + ' | Checkpoint ' + (cp.label || cp.key) + ' | ' + summary : summary;
    }
    const shapes = {
      "NR": "M6 12h12",
      "INTERRUPTED": "M8 5v14M16 5v14",
      "RUNNING": "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2",
      "SKIP": "M5 5l10 7-10 7z M19 5v14"
    };
    function badge(key, count = 0) {
      const tag = element('span', (count ? count.toLocaleString('en-US') + ' ' : '') + displayStatus(key));
      tag.className = 'status';
      tag.dataset.status = key;
      if (judgement.lookup(key)) {
        judgement.paint(tag, key);
        if (count) tag.lastChild.insertData(0, count.toLocaleString('en-US') + ' ');
        return tag;
      }
      if (shapes[key]) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', shapes[key]);
        svg.append(path);
        tag.prepend(svg);
      }
      return tag;
    }
    const judgementOrder = judgement.order.map(item => item.code);
    function byRank(a, b) {
      const rank = k => judgementOrder.includes(k) ? judgementOrder.indexOf(k) : 99;
      return rank(a) - rank(b);
    }
    function verdict(summary, e, row) {
      const cp = e.kind === 'Checkpoint' ? cpOf(e) : null;
      const result = cp?.judgement || e.status;
      if (!result) return;
      const counts = new Map();
      if (cp?.rows.length > 1) for (const o of cp.rows) counts.set(o.judgement, (counts.get(o.judgement) || 0) + 1);
      const box = element('span', '');
      box.className = 'judges';
      const ordered = Array.from(new Set([...counts.keys(), result])).sort(byRank);
      for (const key of ordered) {
        if (key === result) {
          box.append(badge(result, counts.get(result) || 0));
          continue;
        }
        const sub = element('span', counts.get(key).toLocaleString('en-US') + ' ' + displayStatus(key));
        sub.className = 'judge-count';
        box.append(sub);
      }
      summary.append(box);
      if (['FAIL', 'C-PASS', 'BLOCK', 'ERROR'].includes(result) || e.kind === 'Result') {
        row.dataset.alert = result;
        row.dataset.bmcVerdict = result;
        rowObserver.observe(summary);
      }
    }
    const rowObserver = new ResizeObserver(entries => {
      for (const entry of entries) if (entry.target.isConnected) entry.target.closest('tr').style.setProperty('--row-h', entry.target.offsetHeight + 'px');
    });
    function fixedHeaders() {
      const bar = document.querySelector('.log-head'),
        head = document.querySelector('main>table>thead');
      function size() {
        const barHeight = bar.getBoundingClientRect().height;
        document.documentElement.style.setProperty('--nav-h', barHeight + 'px');
        document.documentElement.style.setProperty('--fixed', Math.ceil(barHeight + head.getBoundingClientRect().height) + 'px');
      }
      const observer = new ResizeObserver(size);
      observer.observe(bar);
      observer.observe(head);
      size();
    }
    function goPage(n) {
      const top = document.querySelector('.log-head').getBoundingClientRect().top;
      showPage(n);
      if (top <= 0) window.scrollTo({
        top: 0,
        behavior: 'instant'
      });
    }
    function labelOf(name) {
      const acronym = new Set(['id', 'ids', 'url', 'uri', 'xml', 'json', 'yaml', 'http', 'https', 'ip', 'api', 'uuid', 'sha256']);
      return name.split('.').map(part => part.replace(/_/g, ' ').replace(/[A-Za-z0-9]+/g, w => {
        if (w.toLowerCase() === 'ids') return 'IDs';
        if (acronym.has(w.toLowerCase())) return w.toUpperCase();
        return w.charAt(0).toUpperCase() + w.slice(1);
      })).join(' / ');
    }
    function labelNode(kind, cls, key) {
      const el = element(kind, labelOf(key));
      el.className = cls;
      el.title = key;
      return el;
    }
    const hide = get('hide-http');
    let visible = ids,
      back = null;
    function setVisible(indexes) {
      visible = indexes;
      hide.setAttribute('aria-pressed', String(visible === withoutHttp));
      lastPage = Math.max(1, Math.ceil(visible.length / pageSize));
      get('page').max = lastPage;
      get('page-count').textContent = '/ ' + lastPage;
    }
    function setPage(n) {
      page = Math.max(1, Math.min(lastPage, Math.trunc(n) || 1));
      get('page').value = page;
      get('prev').disabled = page === 1;
      get('next').disabled = page === lastPage;
    }
    function showPage(n, keepBack = false) {
      if (!keepBack) back = null;
      setPage(n);
      const start = (page - 1) * pageSize;
      get('events').replaceChildren(...visible.slice(start, start + pageSize).map(i => eventRow(events[i], i)));
    }
    hide.disabled = withoutHttp.length === ids.length;
    hide.onclick = () => {
      const was = visible,
        first = (page - 1) * pageSize;
      setVisible(was === ids ? withoutHttp : ids);
      const anchor = was.slice(first).find(i => events[i].kind !== 'HTTP') ?? was.slice(0, first).reverse().find(i => events[i].kind !== 'HTTP');
      goPage(Math.floor(Math.max(0, visible.indexOf(anchor)) / pageSize) + 1);
    };
    function jump(index, fromEvidence = false) {
      if (!visible.includes(index)) setVisible(ids);
      setExpanded(index, true);
      showPage(Math.floor(visible.indexOf(index) / pageSize) + 1, fromEvidence);
      const row = get('events').querySelector('[data-index="' + index + '"]');
      row.querySelector('summary').focus({
        preventScroll: true
      });
      row.scrollIntoView({
        block: 'start'
      });
      return row;
    }
    function follow(id, trigger) {
      const idx = byEvidence.get(id);
      if (idx == null) return;
      const original = back;
      back = {
        page,
        visible,
        nodes: Array.from(get('events').children),
        trigger,
        y: scrollY,
        x: scrollX,
        exceptions: [...exceptions],
        previous: original,
        idx
      };
      const row = jump(idx, true);
      row.querySelector('summary').blur();
      const target = row.querySelector('mark');
      if (target) target.scrollIntoView({
        block: 'center'
      });
    }
    function restore() {
      if (!back) return;
      const s = back;
      back = s.previous;
      setVisible(s.visible);
      setPage(s.page);
      exceptions.clear();
      s.exceptions.forEach(i => exceptions.add(i));
      if (s.sourceIndex != null) {
        showPage(page, true);
        const target = get('events').querySelector('[data-index="' + s.sourceIndex + '"] summary');
        target?.focus({
          preventScroll: true
        });
        target?.scrollIntoView({
          block: 'start'
        });
        return;
      }
      get('events').replaceChildren(...s.nodes);
      s.trigger.focus({
        preventScroll: true
      });
      window.scrollTo(s.x, s.y);
    }
    function evidenceControl(list) {
      if (list.length === 1) {
        const id = list[0],
          enabled = byEvidence.get(id) != null;
        const link = element(enabled ? 'button' : 'span', enabled ? id.split('/').at(-1) : id);
        link.title = id;
        if (enabled) {
          link.className = 'ev-go';
          link.onclick = () => follow(id, link);
        }
        return link;
      }
      const select = element('select', '');
      select.className = 'ev-picker';
      select.setAttribute('aria-label', 'Choose HTTP evidence');
      const short = id => id.split('/').at(-1);
      const contiguous = list.every((id, i) => /^EV\d+$/.test(short(id)) && id.slice(0, id.lastIndexOf('/')) === list[0].slice(0, list[0].lastIndexOf('/')) && Number(short(id).slice(2)) === Number(short(list[0]).slice(2)) + i);
      const text = contiguous ? short(list[0]) + ' – ' + short(list.at(-1)) + ' (' + list.length + ')' : list.length + ' evidence IDs';
      const initial = element('option', text);
      initial.value = '';
      select.append(initial);
      for (const id of list) {
        const idx = byEvidence.get(id),
          opt = element('option', summaryFor.get(idx) || id);
        opt.value = id;
        opt.title = id;
        opt.disabled = idx == null;
        select.append(opt);
      }
      select.onchange = () => {
        const id = select.value;
        select.value = '';
        if (id) follow(id, select);
      };
      return select;
    }
    function decorate(summary, detail, index, render) {
      if (referenceAt.has(index)) summary.title = referenceAt.get(index);
      const total = marks[index]?.length;
      if (total) {
        const hint = element('button', total + ' marked');
        hint.className = 'hint';
        hint.title = 'Jump to the first mark';
        hint.onclick = e => {
          e.preventDefault();
          e.stopPropagation();
          detail.open = true;
          setExpanded(index, true);
          render();
          detail.querySelector('mark')?.scrollIntoView({
            block: 'center'
          });
        };
        summary.append(' ', hint);
      }
      if (back?.idx === index) {
        const exit = element('button', '← Back to Checkpoint');
        exit.className = 'ev-back';
        exit.onclick = e => {
          e.preventDefault();
          e.stopPropagation();
          restore();
        };
        summary.prepend(exit);
      }
    }
    const sizes = new ResizeObserver(changes => {
      for (const entry of changes) {
        const el = entry.target,
          panel = el.closest('.checkpoint');
        if (panel && el.isConnected && el.offsetHeight) panel.style.setProperty(el.classList.contains('obs-bar') ? '--bar-height' : '--head-height', el.offsetHeight + 'px');
      }
    });
    function displayBlock(event, index) {
      const original = event.start != null ? raw.slice(event.start, event.end) : event.command ? JSON.stringify(event.command.phasePositions.map(p => phases.get(p)), null, 2) : event.message;
      const spans = marks[index] || [];
      if (event.kind === 'HTTP' && spans.length) {
        const pre = element('pre', '');
        let cursor = 0;
        for (const [a, b] of spans) {
          pre.append(original.slice(cursor, a), element('mark', original.slice(a, b)));
          cursor = b;
        }
        pre.append(original.slice(cursor));
        return pre;
      }
      if (event.kind !== 'Checkpoint') return element('pre', original);
      const panel = element('div', '');
      panel.className = 'checkpoint';
      const node = (tag, cl, t = '') => {
        const el = element(tag, t);
        el.className = cl;
        return el;
      };
      const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
      const stringify = x => typeof x === 'string' ? x || '""' : JSON.stringify(x) ?? '—';
      function pair(label, value) {
        const item = node('div', 'pair');
        item.append(labelNode('div', 'key', label), typeof value === 'string' ? node('div', 'val', value) : value);
        return item;
      }
      function flatten(obj, labels = [], out = new Map()) {
        for (const [k, v] of Object.entries(obj)) {
          const current = [...labels, k];
          if (object(v) && Object.keys(v).length) flatten(v, current, out);else out.set(JSON.stringify(current), v);
        }
        return out;
      }
      function collection(list) {
        const container = node('div', 'collection');
        if (!list.length) return node('div', 'val', '[]');
        if (list.length <= 4 && list.every(x => !object(x) && !Array.isArray(x))) {
          return node('div', 'val', JSON.stringify(list));
        }
        let rows = list.map(x => object(x) ? flatten(x) : new Map([[JSON.stringify(['Value']), x]]));
        let fields = Array.from(new Set(rows.flatMap(r => [...r.keys()])));
        const label = k => JSON.parse(k).join('.');
        const bar = node('div', 'bar'),
          part = node('div', 'part');
        const count = node('span', '');
        bar.append(count);
        container.append(bar);
        if (list.length > 1 && fields.length > 1) {
          const same = fields.filter(k => rows.every(r => r.has(k) && JSON.stringify(r.get(k)) === JSON.stringify(rows[0].get(k))));
          if (same.length < fields.length) {
            for (const k of same) container.append(pair(label(k), stringify(rows[0].get(k))));
            fields = fields.filter(k => !same.includes(k));
          }
        }
        let start = 0;
        const limit = 20;
        const prev = node('button', '', '‹'),
          next = node('button', '', '›');
        prev.setAttribute('aria-label', 'Previous items');
        next.setAttribute('aria-label', 'Next items');
        if (rows.length > limit) bar.append(prev, next);
        container.append(part);
        function draw() {
          const end = Math.min(start + limit, rows.length);
          count.textContent = (rows.length > limit ? start + 1 + '–' + end + ' of ' : '') + rows.length + (rows.length === 1 ? ' item' : ' items');
          prev.disabled = start === 0;
          next.disabled = end === rows.length;
          const grid = node('div', 'grid');
          if (fields.length && fields.length <= 5) {
            grid.style.gridTemplateColumns = '43px repeat(' + fields.length + ',minmax(0,1fr))';
            grid.append(node('div', 'col', '#'), ...fields.map(k => labelNode('div', 'col', label(k))));
            for (let i = start; i < end; i++) {
              grid.append(node('div', 'index', i + 1));
              for (const k of fields) grid.append(node('div', 'entry', rows[i].has(k) ? stringify(rows[i].get(k)) : '—'));
            }
          } else {
            grid.style.gridTemplateColumns = '1fr';
            for (let i = start; i < end; i++) grid.append(node('div', 'entry', JSON.stringify(list[i], null, 2)));
          }
          part.replaceChildren(grid);
        }
        prev.onclick = () => {
          start -= limit;
          draw();
        };
        next.onclick = () => {
          start += limit;
          draw();
        };
        draw();
        return container;
      }
      function format(v) {
        if (typeof v === 'string' && byEvidence.get(v) != null) return evidenceControl([v]);
        if (Array.isArray(v)) return collection(v);
        if (!object(v) || !Object.keys(v).length) return node('div', 'val', stringify(v));
        const box = node('div', 'nested');
        const large = x => Array.isArray(x) && x.length > 0 && x.some(y => object(y) || Array.isArray(y));
        for (const [k, value] of Object.entries(v).sort((a, b) => Number(large(a[1])) - Number(large(b[1])))) box.append(pair(k, format(value)));
        return box;
      }
      const cp = cpOf(event);
      if (!cp) return element('pre', original);
      if (cp.expected != null) panel.append(pair('Expected', format(cp.expected)));
      if (cp.status && cp.status !== 'Completed') panel.append(pair('Status', cp.status));
      if (cp.reason) panel.append(pair('State reason', cp.reason));
      if (cp?.rows.length) {
        panel.dataset.key = cp.key;
        const all = cp.rows;
        const body = node('div', 'obs-body'),
          bar = node('div', 'obs-bar');
        const groups = new Map();
        for (const record of all) groups.set(record.judgement, (groups.get(record.judgement) || 0) + 1);
        const state = observedPages.get(index) || {
          start: 0,
          filter: ''
        };
        observedPages.set(index, state);
        const filter = node('select', 'obs-filter');
        filter.setAttribute('aria-label', 'Observation judgement');
        for (const [key, num] of [['', all.length], ...Array.from(groups).sort(([a], [b]) => byRank(a, b))]) {
          const opt = node('option', '', (displayStatus(key) || 'All') + ' (' + num + ')');
          opt.value = key;
          filter.append(opt);
        }
        filter.value = state.filter;
        const prev = node('button', '', '‹'),
          next = node('button', '', '›'),
          picker = node('select', 'obs-pages');
        picker.setAttribute('aria-label', 'Observation page');
        prev.setAttribute('aria-label', 'Previous observations');
        next.setAttribute('aria-label', 'Next observations');
        const range = node('span', 'range');
        range.setAttribute('aria-live', 'polite');
        bar.append(node('b', 'cp-label', 'Step ' + event.step + ' / ' + (cp.label || cp.key)), range);
        if (groups.size > 1) bar.append(filter);
        const controls = node('div', 'obs-controls');
        controls.append(prev, picker, next);
        bar.append(controls);
        if (all.length > 1) {
          panel.append(bar);
          sizes.observe(bar);
        }
        panel.append(body);
        function observation(o) {
          const item = node('section', 'observation');
          item.dataset.obs = o.observation_id;
          item.dataset.judgement = o.judgement;
          item.dataset.bmcVerdict = o.judgement;
          item.dataset.stamp = o.timestamp || '';
          const stamp = localTime(o.timestamp) || '—';
          const heading = node('div', 'obs-title', [o.observation_id, o.sequence != null ? '#' + o.sequence : '', stamp].filter(Boolean).join(' · '));
          heading.title = o.timestamp || '';
          const chip = badge(o.judgement);
          heading.append(chip);
          item.append(heading);
          for (const [k, label] of [['target_id', 'Target id'], ['expected', 'Expected'], ['reason', 'Reason'], ['note', 'Note']]) {
            if (Object.hasOwn(o, k)) item.append(pair(label, format(o[k])));
          }
          const ids = structured.pools[o.evidence_ids];
          if (ids.length) item.append(pair('Evidence IDs', evidenceControl(ids)));
          item.append(pair('Actual', format(o.actual)));
          return item;
        }
        function tableLayout() {
          // Profile the complete checkpoint once. Never change columns on page/filter changes.
          const actual = new Map(all.map(o => [o, object(o.actual) ? flatten(o.actual) : new Map([['[]', o.actual]])]));
          const keys = [...new Set([...actual.values()].flatMap(m => [...m.keys()]))];
          const get = (o, k) => actual.get(o).get(k);
          const field = k => JSON.parse(k).join('.') || 'Actual';
          const evidence = o => structured.pools[o.evidence_ids];
          const one = o => evidence(o).length === 1 ? evidence(o)[0] : null;
          const evText = o => one(o)?.split('/').at(-1) ?? (evidence(o).length ? evidence(o).length + ' IDs' : '—');
          const same = fn => {
            const base = JSON.stringify(fn(all[0]));
            return all.every(o => JSON.stringify(fn(o)) === base);
          };
          const commonEV = same(o => o.evidence_ids);
          const hasTarget = all.some(o => Object.hasOwn(o, 'target_id'));
          const multiEvidence = !commonEV && all.some(o => evidence(o).length);
          const cols = [],
            common = [];
          function col(title, fn, width, type = '', key) {
            cols.push({
              title,
              fn,
              width,
              type,
              key
            });
          }
          const available = keys.filter(k => !all.every(o => one(o) && get(o, k) === one(o)) && !(hasTarget && all.every(o => o.target_id !== undefined && get(o, k) === o.target_id)));
          // Combine two fields only if their concatenation reproduces every original target.
          let groupKey, fragment;
          if (hasTarget && available.length <= 24) {
            outer: for (const a of available) for (const b of available) {
              if (a !== b && all.every(o => get(o, a) && get(o, b) && typeof get(o, a) === 'string' && typeof get(o, b) === 'string' && o.target_id === get(o, a) + '#' + get(o, b))) {
                groupKey = a;
                fragment = b;
                break outer;
              }
            }
          }
          const groupEV = groupKey && multiEvidence;
          const groupId = o => JSON.stringify([get(o, groupKey), groupEV ? o.evidence_ids : null]);
          const dateSame = same(o => localTime(o.timestamp).slice(0, 10));
          col('Time', o => {
            const t = localTime(o.timestamp);
            return (dateSame && t.length > 11 ? t.slice(11) : t) || '—';
          }, dateSame ? 103 : 164, 'time');
          col('Observation', o => o.observation_id, 100, 'id');
          if (multiEvidence && !groupEV) col('Evidence', evText, 85, 'ev');
          if (commonEV && evidence(all[0]).length) {
            bar.insertBefore(evidenceControl(evidence(all[0])), controls);
          }
          if (hasTarget && !groupKey) col('Target id', o => o.target_id, null);
          const varying = [];
          for (const k of available) {
            if (k === groupKey) continue;
            const first = get(all[0], k);
            if (k !== fragment && same(o => get(o, k))) {
              if (first !== undefined && !(Array.isArray(first) && !first.length) && stringify(first).length <= 75) common.push([field(k), stringify(first)]);
              continue;
            }
            if (varying.some(prev => all.every(o => get(o, prev) === get(o, k)))) continue;
            varying.push(k);
          }
          if (groupKey) {
            const diversity = new Map(varying.map(k => [k, new Set(all.map(o => JSON.stringify(get(o, k)))).size]));
            varying.sort((a, b) => diversity.get(b) - diversity.get(a));
          }
          const summarise = v => Array.isArray(v) ? String(v.length) : v === undefined ? '—' : stringify(v);
          for (const k of varying.slice(0, 4)) {
            const len = all.reduce((max, o) => Math.max(max, summarise(get(o, k)).length), field(k).length);
            col(field(k), o => summarise(get(o, k)), len <= 16 ? Math.max(68, len * 7 + 18) : null, all.every(o => Array.isArray(get(o, k))) ? 'list' : 'value-field', k);
          }
          if (varying.length > 4 || !cols.some(c => !c.width) && !(hasTarget || common.length)) {
            col('Actual', o => stringify(o.actual), null);
          }
          if (!cols.some(c => !c.width)) cols.at(-1).width = null;
          if (groups.size > 1) col('Result', o => o.judgement, 96, 'result');
          if (common.length) {
            const shared = node('div', 'ob-common');
            for (const [k, v] of common.slice(0, 3)) {
              const el = node('span', '');
              el.append(labelNode('b', '', k), v);
              shared.append(el);
            }
            panel.insertBefore(shared, bar);
          }
          const ordered = cols.map((c, i) => i);
          const fields = ordered.filter(i => cols[i].type === 'value-field');
          const diversity = i => new Set(all.map(o => JSON.stringify(get(o, cols[i].key)))).size;
          const scores = new Map(fields.map(i => [i, diversity(i)]));
          // Keep related low-cardinality fields together, as in the approved grouped view.
          const groupingKeys = fields.filter(i => scores.get(i) <= Math.sqrt(all.length) && all.every(o => get(o, cols[i].key) != null));
          const dFields = groupingKeys.sort((a, b) => scores.get(b) - scores.get(a)).concat(fields.filter(i => !groupingKeys.includes(i)).sort((a, b) => scores.get(a) - scores.get(b)));
          const dOrder = ordered.map(i => fields.includes(i) ? dFields[fields.indexOf(i)] : i);
          function makeTable(slice) {
            const table = node('table', 'ob-grid'),
              head = document.createElement('thead'),
              hdr = document.createElement('tr');
            table.setAttribute('aria-label', 'Checkpoint observations');
            const flexible = cols.filter(c => !c.width);
            for (const c of cols) {
              const th = labelNode('th', '', c.title);
              th.scope = 'col';
              if (c.width) th.style.width = c.width + 'px';else if (groupKey && flexible.length === 2 && c === flexible[0]) th.style.width = '35%';
              hdr.append(th);
            }
            head.append(hdr);
            sizes.observe(head);
            const container = document.createElement('tbody');
            table.append(head, container);
            let last = null;
            const original = new WeakMap();
            const setOrder = row => {
              if (original.has(row)) return;
              original.set(row, Array.from(row.cells));
              const cells = original.get(row);
              for (const idx of dOrder) row.append(cells[idx]);
            };
            const groupHeights = new ResizeObserver(entries => {
              for (const {
                target
              } of entries) if (target.isConnected && target.offsetHeight) {
                let row = target.parentElement.nextElementSibling;
                while (row && !row.classList.contains('ob-group')) {
                  row.style.setProperty('--ev-height', target.offsetHeight + 'px');
                  row = row.nextElementSibling;
                }
              }
            });
            function joinValues() {
              if (!groupKey) return;
              table.classList.add('grouped');
              setOrder(hdr);
              const entries = Array.from(container.rows);
              for (const row of entries) {
                if (row.classList.contains('ob-group')) groupHeights.observe(row.cells[0]);
                if (!row.classList.contains('observation')) continue;
                setOrder(row);
                const cells = original.get(row);
                row.groupValues = JSON.stringify(groupingKeys.map(i => cells[i].mergeKey));
                for (const i of fields) {
                  const td = original.get(row)[i];
                  if (td.firstElementChild) td.textContent = td.textContent;
                  td.hidden = false;
                  td.removeAttribute('rowspan');
                  td.classList.remove('merged');
                }
              }
              for (const i of fields) {
                let run = [];
                function flush() {
                  if (run.length >= 3) {
                    const first = run[0];
                    first.rowSpan = run.length;
                    first.classList.add('merged');
                    first.replaceChildren(node('span', '', first.textContent));
                    for (const cell of run.slice(1)) cell.hidden = true;
                  }
                  run = [];
                }
                for (const row of entries) {
                  const cell = original.get(row)?.[i];
                  if (!cell || cell.mergeKey == null) {
                    flush();
                    continue;
                  }
                  const prev = run.at(-1);
                  if (prev && (prev.mergeKey !== cell.mergeKey || prev.parentNode.groupValues !== row.groupValues || prev.parentNode.dataset.judgement !== row.dataset.judgement || Number(row.dataset.pos) !== Number(prev.parentNode.dataset.pos) + 1)) flush();
                  run.push(cell);
                }
                flush();
              }
            }
            function wideRow(cl) {
              const row = node('tr', cl),
                cell = node('td', '');
              cell.colSpan = cols.length;
              row.append(cell);
              container.append(row);
              return cell;
            }
            for (const o of slice) {
              if (groupKey && last !== groupId(o)) {
                last = groupId(o);
                const cell = wideRow('ob-group');
                if (groupEV && evidence(o).length) cell.append(evidenceControl(evidence(o)));
                cell.append(labelNode('span', '', field(groupKey)), get(o, groupKey));
              }
              const tr = node('tr', 'observation');
              tr.dataset.obs = o.observation_id;
              tr.dataset.pos = o.sequence;
              tr.dataset.judgement = o.judgement;
              tr.dataset.bmcVerdict = o.judgement;
              tr.dataset.stamp = o.timestamp || '';
              for (const c of cols) {
                const td = node('td', c.type),
                  value = c.fn(o) ?? '—';
                if (c.type === 'id') {
                  const btn = node('button', 'ob-id', value);
                  btn.title = 'View full observation' + (o.sequence != null ? ' · #' + o.sequence : '');
                  btn.setAttribute('aria-expanded', 'false');
                  btn.onclick = () => {
                    const open = btn.getAttribute('aria-expanded') === 'true';
                    container.querySelector('.ob-detail')?.remove();
                    container.querySelector('.selected')?.classList.remove('selected');
                    container.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded', 'false');
                    if (open) {
                      joinValues();
                      return;
                    }
                    tr.classList.add('selected');
                    btn.setAttribute('aria-expanded', 'true');
                    const content = wideRow('ob-detail'),
                      full = observation(o);
                    full.className = 'ob-full';
                    full.removeAttribute('data-obs');
                    content.append(full);
                    tr.after(content.parentElement);
                    joinValues();
                    if (tr.getBoundingClientRect().bottom > innerHeight - 160) tr.scrollIntoView({
                      block: 'center'
                    });
                  };
                  td.append(btn);
                } else if (c.type === 'ev' && evidence(o).length) {
                  td.append(evidenceControl(evidence(o)));
                } else if (c.type === 'result') {
                  td.append(badge(value));
                } else {
                  td.textContent = value;
                  if (c.type === 'value-field') {
                    const v = get(o, c.key);
                    if (v != null && v !== '' && typeof v !== 'object') td.mergeKey = JSON.stringify(v);
                  }
                  if (c.type === 'time') td.title = o.timestamp || '';
                }
                tr.append(td);
              }
              container.append(tr);
            }
            joinValues();
            return table;
          }
          return makeTable;
        }
        const makeTable = all.length > 1 ? tableLayout() : null;
        function draw(move) {
          const rows = state.filter ? all.filter(o => o.judgement === state.filter) : all;
          const end = Math.min(rows.length, state.start + pageSize);
          range.textContent = 'Observations  ' + (state.start + 1) + '–' + end + ' of ' + rows.length;
          controls.hidden = rows.length <= pageSize;
          prev.disabled = state.start === 0;
          next.disabled = end === rows.length;
          picker.replaceChildren();
          for (let i = 0; i < rows.length; i += pageSize) {
            const last = Math.min(i + pageSize, rows.length) - 1;
            const option = node('option', '', 1 + i / pageSize + ' / ' + Math.ceil(rows.length / pageSize) + '   ·   ' + rows[i].observation_id + ' – ' + rows[last].observation_id);
            option.value = String(i);
            picker.append(option);
          }
          picker.value = String(state.start);
          const slice = rows.slice(state.start, end);
          body.replaceChildren(makeTable ? makeTable(slice) : observation(slice[0]));
          body.scrollTop = 0;
          if (move && panel.getBoundingClientRect().top < document.querySelector('main>table>thead th').getBoundingClientRect().bottom) panel.scrollIntoView({
            block: 'start'
          });
        }
        filter.onchange = () => {
          state.filter = filter.value;
          state.start = 0;
          draw(true);
        };
        picker.onchange = () => {
          state.start = Number(picker.value);
          draw(true);
        };
        prev.onclick = () => {
          state.start -= pageSize;
          draw(true);
        };
        next.onclick = () => {
          state.start += pageSize;
          draw(true);
        };
        draw(false);
        return panel;
      }
      if (!panel.childElementCount) return element('pre', original);
      return panel;
    }
    function eventRow(event, index) {
      const row = document.createElement('tr');
      row.dataset.kind = event.kind;
      row.dataset.index = index;
      row.append(timeCell(event), element('td', event.kind));
      const cell = document.createElement('td');
      const detail = document.createElement('details');
      const summary = element('summary', '');
      const text = element('span', caption(event, index));
      text.className = 'event-title';
      summary.append(text);
      verdict(summary, event, row);
      decorate(summary, detail, index, renderEvidence);
      detail.append(summary);
      const addsInfo = event.kind === 'HTTP' || event.command || cpOf(event) || event.clock.notes.length || event.clock.moments.length > 1 || event.clock.elapsed || event.start != null && raw.slice(event.start, event.end).trim() !== event.message;
      if (!addsInfo) {
        summary.classList.add('plain');
        summary.tabIndex = -1;
        cell.append(summary);
        row.append(cell);
        return row;
      }
      function renderEvidence() {
        const pre = detail.children[1];
        if (detail.open && !pre) detail.append(timedBlock(event, index));else if (!detail.open && pre) pre.remove();
      }
      detail.open = exceptions.has(index);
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
    const anomalySelect = get('anomalies');
    const optionsByStatus = new Map(judgementOrder.slice(1).map(status => {
      const group = document.createElement('optgroup');
      group.label = displayStatus(status);
      return [status, group];
    }));
    let lastResult = -1;
    events.forEach((event, index) => {
      if (event.kind === 'Result') lastResult = index;
      for (const status of new Set([event.status, cpOf(event)?.judgement, ...(event.anomalies || [])])) {
        const group = optionsByStatus.get(status);
        if (!group) continue;
        const option = element('option', '#' + (index + 1) + ' · ' + caption(event, index));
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
    get('prev').onclick = () => goPage(page - 1);
    get('next').onclick = () => goPage(page + 1);
    const pageInput = get('page');
    function enterPage() {
      if (pageInput.value === '') pageInput.value = page;else goPage(Number(pageInput.value));
    }
    pageInput.onchange = enterPage;
    pageInput.onkeydown = event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        enterPage();
      }
    };
    get('collapse').disabled = !events.length;
    if (lastResult >= 0) {
      const last = events[lastResult],
        result = get('result');
      if (last.status) {
        result.dataset.status = last.status;
        if (judgement.lookup(last.status)) {
          judgement.paint(result, last.status);
          const caption = element('span', 'Jump to result');
          caption.className = 'jump-caption';
          result.prepend(caption);
        } else result.append(badge(last.status));
      }
      result.title = 'Jump to final Case result';
    }
    get('collapse').onclick = () => {
      if (!exceptions.size && !get('events').querySelector('details[open]') && !back) return;
      const top = document.querySelector('main>table>thead th').getBoundingClientRect().bottom;
      const anchor = Array.from(get('events').children).find(row => row.getBoundingClientRect().bottom > top + 1);
      const y = anchor?.getBoundingClientRect().top;
      const id = anchor?.dataset.index;
      exceptions.clear();
      for (let snap = back; snap; snap = snap.previous) {
        snap.exceptions = [];
        snap.sourceIndex = snap.sourceIndex ?? snap.trigger.closest('tr[data-index]')?.dataset.index;
      }
      showPage(page, true);
      if (anchor) {
        const row = get('events').querySelector('[data-index="' + id + '"]');
        if (row) window.scrollBy(0, row.getBoundingClientRect().top - Math.max(top, y));
      }
    };
    fixedHeaders();
    get('empty').hidden = Boolean(events.length);
    showPage(1);
    if (/^#event-\d+$/.test(location.hash)) {
      const i = Number(location.hash.slice(7));
      if (events[i]) {
        const tr = jump(i);
        tr.querySelector("summary").blur();
        tr.scrollIntoView({
          block: "start"
        });
        const marked = tr.querySelector("mark");
        if (marked) marked.scrollIntoView({
          block: "center"
        });
      }
    }
  }

  // A single list may be referenced thousands of times. Keep M2's pool indexes
  // for saved Step records and intern any additional lists in the projection.
  function pack(model) {
    const {
      caseName,
      taskName,
      raw = '',
      phase,
      runId,
      manualOverride,
      executionStatus,
      limitations,
      evidence = {},
      marks = {},
      steps = [],
      records = [],
      facts = []
    } = model;
    const pools = [...(model.evidencePools || [])];
    const interned = new Map(pools.map((list, i) => [list, i]));
    const empty = [];
    function compact(row) {
      const list = Array.isArray(row.evidence_ids) ? row.evidence_ids : empty;
      if (!interned.has(list)) interned.set(list, pools.push(list) - 1);
      return {
        ...row,
        evidence_ids: interned.get(list)
      };
    }
    const byLabel = Object.create(null);
    for (const [id, cp] of Object.entries(model.structured?.byLabel || {})) {
      byLabel[id] = {
        ...cp,
        rows: cp.rows.map(compact)
      };
    }
    return {
      caseName,
      taskName,
      raw,
      phase,
      runId,
      manualOverride,
      executionStatus,
      limitations,
      events: model.events || window.ExecutionLogEvents.parse(raw),
      evidence,
      marks,
      structured: {
        byLabel,
        pools
      },
      steps,
      records,
      facts: facts.map(f => f.type === 'observation' ? compact(f) : f)
    };
  }
  function serialize(model) {
    const payload = JSON.stringify(model).replace(/</g, '\\u003c');
    // A nonce permits only the local renderer, while CSP also blocks remote requests.
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Test log</title><style>${css}${window.BmcJudgement.offlineStyles}</style></head><body>${markup}
<script type="application/json" id="log-data">${payload}</script><script nonce="${nonce}">
const dataElement=document.getElementById('log-data');
const data=JSON.parse(dataElement.textContent);
dataElement.remove();
(${openLog.toString()})((${window.BmcJudgement.createJudgement.toString()})(),data);
</script></body></html>`;
  }
  function download(model) {
    const safe = value => Array.from(String(value || 'Log').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')).slice(0, 72).join('').replace(/[. ]+$/g, '');
    const file = document.createElement('a');
    file.download = safe(model.taskName) + '__' + safe(model.caseName) + '__test.html';
    const url = URL.createObjectURL(new Blob([serialize(model)], {
      type: 'text/html;charset=utf-8'
    }));
    try {
      file.href = url;
      file.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  function mount(model) {
    const data = pack(model);
    const style = document.createElement('style');
    style.textContent = css + window.BmcJudgement.offlineStyles;
    document.head.append(style);
    document.body.innerHTML = markup; // Constant shell only. Log text is never parsed as HTML.
    openLog(window.BmcJudgement, data, () => download(data));
  }
  window.ExecutionLogHtml = {
    build: model => serialize(pack(model)),
    mount
  };
})();
