const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {exportedLogRaw}=require('./execution_log_download.cjs');
const {chromium}=require('C:/Users/david.huang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],writes=[];
page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.stack);});
await page.addInitScript(()=>{localStorage.setItem('bmc-execution-tabs-v1',JSON.stringify({ids:['a','b'],active:'a'}));window.streams=[];window.EventSource=class{constructor(){window.streams.push(this);}close(){}};});
const cases=Array.from({length:50},(_,i)=>({id:'c'+i,tc_name:'RF-01-'+String(i+1).padStart(3,'0'),automation:i===1?'semi_automatic':i===2?'manual':i===3?null:'automatic',script_kind:'single',selected:false,status:'TBD',parameter_count:1,log_text:'Evidence '+i}));
const a={id:'a',name:'Test A',plan_id:'plan-a',testcases:cases,counts:{Passed:0,Failed:0},execution_active:false},b={...a,id:'b',name:'Test B',plan_id:'plan-b',testcases:[{...cases[0],automation:'semi_automatic',log_text:'Other Task evidence'}]};
const project={id:'p',name:'Project',plans:[{id:'plan-a',name:'Plan A',testcases:cases,folders:[],tasks:[a]},{id:'plan-b',name:'Plan B',testcases:b.testcases,folders:[],tasks:[b]}]};
let selection=[],stopped=false,session=null,conflict=false,completed=[];
await page.route('http://controls.test/**',async route=>{
 const u=new URL(route.request().url()),pathname=u.pathname,method=route.request().method(),body=method==='GET'?null:route.request().postDataJSON();if(body)writes.push({path:pathname,body});let data={};
 const task=pathname.includes('/b/')?b:a;
 if(pathname==='/api/projects')data={projects:[project]};
 else if(pathname==='/api/tasks')data={tasks:[a,b].map(t=>({...t,task_type:'Test',project_id:'p'}))};
 else if(pathname.endsWith('/summary'))data=task;
 else if(pathname.endsWith('/logs'))data={log_text:task.testcases.find(c=>c.id===pathname.split('/')[5]).log_text};
 else if(pathname.endsWith('/settings'))data={host:'https://fixture.invalid',username:'fixture'};
 else if(pathname.endsWith('/definition')){if(method==='PUT'&&conflict){await route.fulfill({status:409,json:{error:'Parameters changed in another window.'}});return;}data={source:'TEST_CASE = {}',metadata:{parameters:{timeout:{type:'integer',default:5},enabled:{type:'boolean',default:false}}},settings:{timeout:5,enabled:false},settings_revision:12};}
 else if(pathname.endsWith('/selection')){for(const [id,selected] of Object.entries(body.changes))task.testcases.find(c=>c.id===id).selected=selected;}
 else if(pathname.endsWith('/execution/start')){selection=body.testcase_ids;task.execution_active=true;stopped=false;completed=[];for(const c of task.testcases)if(selection.includes(c.id))c.status='TBD';data={execution_token:'token'};}
 else if(pathname==='/api/run'){a.testcases.find(c=>c.id===body.testcase_id).status='Running';session='session';data={session_id:session};}
 else if(pathname==='/api/tasks/a/execution/stop'){stopped=true;session=null;a.testcases.find(c=>c.status==='Running').status='Block';}
 else if(pathname.endsWith('/execution/finish')){a.execution_active=false;}
 else if(pathname.endsWith('/execution'))data={execution_active:task.execution_active,testcase_ids:selection,execution_token:'token',session_id:session,stop_requested:stopped,completed_testcase_ids:completed};
 else if(pathname.startsWith('/api/'))data={};
 else{await route.fulfill({body:fs.readFileSync(path.resolve(__dirname,'../static',pathname==='/'?'index.html':pathname.slice(1))),contentType:pathname.endsWith('.js')?'application/javascript':pathname.endsWith('.css')?'text/css':'text/html'});return;}
 await route.fulfill({json:pathname.endsWith('/logs')?data:JSON.parse(JSON.stringify(data,(key,value)=>['log_text','result'].includes(key)?undefined:value))});
});
await page.goto('http://controls.test/#/execution');await page.locator('.execution-case-row').first().waitFor();
assert.equal(await page.locator('.execution-toolbar [data-action=run],.execution-toolbar [data-action=stop]').count(),1);
assert.equal(await page.locator('[data-action=execution-run-one],[data-action=execution-select-all],[data-action=execution-stop-one]').count(),0);
assert.deepEqual(await page.locator('[data-execution-case=c1] button').evaluateAll(buttons=>buttons.map(b=>b.dataset.action)),['execution-annotation']);
const parameters=page.locator('.execution-toolbar [data-action=execution-parameters]');
assert.equal(await parameters.count(),1);
assert.equal(await parameters.isDisabled(),true);
assert.equal(await page.locator('.execution-case-table thead').count(),0);
assert.equal(await page.locator('.execution-case-row').first().locator('td').count(),3);
assert.equal(await page.locator('.execution-toolbar [data-action=execution-report-preview]').count(),1);
assert.equal(await page.locator('.execution-case-row [data-action=execution-report-preview],[data-action=execution-log]').count(),0);
const toolbar=page.getByRole('toolbar',{name:'Task controls'});
const settings=toolbar.getByRole('button',{name:'Settings',exact:true});
const menu=toolbar.getByRole('group',{name:'Settings',exact:true});
assert.deepEqual(await toolbar.getByRole('button').allTextContents(),['Clear','Run','Settings']);
await settings.press('Enter');
assert.deepEqual(await menu.getByRole('button').allTextContents(),['Parameters','Scope','Connection','Report']);
assert.equal(await menu.getByRole('button',{name:'Report'}).isDisabled(),true);
await page.keyboard.press('Escape');
assert.equal(await menu.isVisible(),false);
assert.equal(await toolbar.locator('button svg').count(),0);
assert.equal(await page.getByRole('link',{name:'Test Plans',exact:true}).count(),0);assert.equal(await page.getByRole('link',{name:'Task Info',exact:true}).count(),0);assert.equal(await page.locator('.execution-summary,.case-editor').count(),0);
// Saving a row dialog redraws the same Task. Keep the operator's place in the list.
const scroller=page.locator('.execution-case-scroll');
const annotation=page.locator('[data-execution-case=c33] [data-action=execution-annotation]');
await annotation.scrollIntoViewIfNeeded();
const beforeSave=await scroller.evaluate(el=>el.scrollTop);
assert.ok(beforeSave>0);
await annotation.click();
await page.locator('.execution-dialog [name=reason]').fill('Scroll regression');
await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/projects')),page.locator('.execution-dialog [type=submit]').click()]);
await page.waitForFunction(()=>document.querySelector('#workspace').getAttribute('aria-busy')==='false');
assert.equal(await scroller.evaluate(el=>el.scrollTop),beforeSave);
await page.locator('#execution-filter').selectOption('operator');assert.equal(await page.locator('.execution-case-row').count(),2);
async function selectRow(id,modifiers=[]){
 await Promise.all([page.waitForResponse(r=>r.url().endsWith('/selection')),page.locator('[data-execution-case='+id+']').click({modifiers})]);
}
await selectRow('c1');await selectRow('c2',['Control']);
assert.deepEqual(cases.filter(c=>c.selected).map(c=>c.id),['c1','c2']);
await Promise.all([page.waitForResponse(r=>r.url().endsWith('/selection')),page.locator('[data-action=execution-select-none]').click()]);
assert.equal(cases.filter(c=>c.selected).length,0);
await page.locator('#execution-filter').selectOption('automatic');assert.equal(await page.locator('.execution-case-row').count(),47);
await selectRow('c0');await selectRow('c49',['Shift']);
assert.equal(cases.filter(c=>c.selected).length,47);
const top=await page.locator('.execution-toolbar').evaluate(e=>e.getBoundingClientRect().top);await page.locator('.execution-case-scroll').evaluate(e=>e.scrollTop=1500);assert.equal(await page.locator('.execution-toolbar').evaluate(e=>e.getBoundingClientRect().top),top);
await page.locator('.execution-case-scroll').evaluate(e=>e.scrollTop=0);
assert.equal(await parameters.isDisabled(),true);
await page.locator('#execution-filter').selectOption('operator');
await page.locator('[data-execution-case=c2]').focus();
assert.equal(await parameters.getAttribute('data-id'),'c2');
await page.locator('[data-execution-case=c1]').focus();
assert.equal(await parameters.getAttribute('data-id'),'c1');
await settings.click();await parameters.click();await page.locator('[name="p:timeout"]').fill('9');
page.once('dialog',dialog=>dialog.dismiss());await page.keyboard.press('Escape');assert.equal(await page.locator('.plan-parameters-dialog').count(),1);
conflict=true;await page.locator('.plan-parameters-dialog [type=submit]').click();await page.getByText('Parameters changed in another window.').waitFor();assert.equal(await page.locator('[name="p:timeout"]').inputValue(),'9');conflict=false;
await page.locator('.plan-parameters-dialog [type=submit]').click();await page.locator('.plan-parameters-dialog').waitFor({state:'detached'});assert.equal(writes.at(-1).path,'/api/plans/plan-a/testcases/c1/definition');assert.equal(writes.at(-1).body.settings_revision,12);assert.equal(writes.at(-1).body.settings.timeout,9);
await page.locator('#execution-filter').selectOption('automatic');await page.locator('[data-action=execution-annotation]').first().click();await page.locator('.execution-dialog [name=status]').selectOption('Block');await page.locator('.execution-dialog [name=reason]').fill('Fixture annotation');await page.locator('.execution-dialog [type=submit]').click();await page.locator('.execution-dialog').waitFor({state:'detached'});assert.equal(writes.at(-2).path,'/api/tasks/a/testcases/c0/status');assert.equal(writes.at(-1).body.task_id,'a');
await settings.click();
await menu.getByRole('button',{name:'Scope'}).click();
const scopeGaps=await page.locator('.execution-dialog[data-kind=scope]').evaluate(d=>{const box=e=>e.getBoundingClientRect(),dialog=box(d),title=box(d.querySelector('h2')),name=box(d.querySelector('.execution-dialog-header .help')),close=box(d.querySelector('[data-execution-close]')),select=box(d.querySelector('[data-scope-all]')),list=box(d.querySelector('.table-wrap')),save=box(d.querySelector('[type=submit]'));return {top:title.top-dialog.top,close:close.top-title.top,nameToSelect:select.top-name.bottom,selectToList:list.top-select.bottom,listToSave:save.top-list.bottom,bottom:dialog.bottom-save.bottom};});
for(const key of ['top','nameToSelect','listToSave','bottom'])assert.ok(Math.abs(scopeGaps[key]-18)<1,JSON.stringify(scopeGaps));assert.ok(Math.abs(scopeGaps.close)<1,JSON.stringify(scopeGaps));assert.ok(Math.abs(scopeGaps.selectToList-12)<1,JSON.stringify(scopeGaps));
await page.locator('.execution-dialog [type=submit]').click();await page.locator('.execution-dialog').waitFor({state:'detached'});assert.equal(writes.at(-1).path,'/api/tasks/a/testcases/import');assert.equal(writes.at(-1).body.testcases.length,50);
await page.locator('#execution-task-select').selectOption('b');await page.locator('#execution-panel[data-execution-task-id=b]').waitFor();await settings.click();await menu.getByRole('button',{name:'Connection'}).click();await page.locator('[data-drawer-content] [name=host]').fill('https://other-fixture.invalid');await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/tasks/b/settings')&&r.request().method()==='PUT'),page.locator('[data-drawer-save]').click()]);await page.locator('[data-drawer-content][aria-busy=false] [name=host]').waitFor();await page.locator('[data-drawer-close]').click();await page.locator('[data-drawer-content]').waitFor({state:'detached'});assert.equal(writes.at(-1).path,'/api/tasks/b/settings');
await page.locator('[data-execution-case=c0]').click();
await page.waitForFunction(()=>document.querySelector('[data-execution-events] td:last-child')?.textContent==='Other Task evidence');
assert.deepEqual(await page.locator('[data-execution-events] tr td').allTextContents(),['—','Other Task evidence']);
const list=await scroller.boundingBox(),pane=await page.locator('.execution-log-pane').boundingBox();assert.ok(list.x+list.width<=pane.x+1);
assert.equal(list.width,579);
assert.equal(await page.locator('.execution-log-pane select,[data-execution-export-format]').count(),0);
const logHeading=page.locator('.execution-log-pane header h2[data-execution-log-case]');
assert.equal(await logHeading.textContent(),b.testcases[0].tc_name);
const secondLine=page.locator('.execution-log-pane header p').filter({has:page.locator('[data-execution-log-notice]')});
assert.match(await secondLine.innerText(),/^Test Log\s+Showing the latest 100 events\./);
assert.ok((await secondLine.boundingBox()).y>=(await logHeading.boundingBox()).y+(await logHeading.boundingBox()).height);
const [htmlDownload]=await Promise.all([page.waitForEvent('download'),page.locator('[data-execution-export]').click()]);
assert.equal(htmlDownload.suggestedFilename(),'Test B__RF-01-001__test.html');
assert.equal(await exportedLogRaw(htmlDownload),'Other Task evidence');
await settings.click();await parameters.click();await page.locator('.plan-parameters-dialog fieldset').waitFor();
a.execution_active=true;await page.waitForFunction(()=>document.querySelector('.execution-toolbar [data-action=run]')?.disabled);assert.equal(await page.locator('[data-action=run]').isDisabled(),true);assert.equal(await page.locator('[data-action=execution-parameters]:not(:disabled)').count(),0);assert.equal(await page.locator('.plan-parameters-dialog [name="p:timeout"]').isDisabled(),true);a.execution_active=false;await page.waitForFunction(()=>document.querySelector('.execution-toolbar [data-action=run]') && !document.querySelector('.execution-toolbar [data-action=run]').disabled).catch(async e=>{console.log({active:a.execution_active,stopped,session,last:writes.slice(-6),ui:await page.locator('#workspace').innerText()});throw e;});
await page.locator('.plan-parameters-dialog [name="p:timeout"]:enabled').waitFor();await page.keyboard.press('Escape');
await page.locator('#execution-task-select').selectOption('a');await page.locator('#execution-panel[data-execution-task-id=a]').waitFor();
const caseRow=id=>page.locator('[data-execution-case="'+id+'"]');
async function expectPreview(id){
 await page.waitForFunction(id=>document.querySelector('.execution-toolbar [data-action=execution-report-preview]')?.dataset.id===id,id);
 assert.equal(await page.locator('[data-execution-log-case]').textContent(),cases.find(c=>c.id===id).tc_name);
}
await caseRow('c49').focus();
await expectPreview('c49');
const selectedBeforeRun=cases.filter(c=>c.selected).map(c=>c.id);
const selectionWrites=()=>writes.filter(w=>w.path.endsWith('/selection')).length;
const writesBeforeRun=selectionWrites();
await page.locator('[data-action=run]').click();await page.waitForFunction(()=>window.streams.length===1);assert.equal(selection.length,47);assert.equal(await page.locator('.execution-toolbar [data-action=run]').count(),0);assert.equal(await page.locator('.execution-toolbar [data-action=stop]').count(),1);assert.equal(await page.locator('.execution-case-table :is([data-action=execution-run-one],[data-action=execution-stop-one],[data-action=run],[data-action=stop])').count(),0);assert.equal(await page.locator('[data-action=execution-select-none]').isDisabled(),true);assert.equal(await page.locator('[data-action=execution-parameters]:not(:disabled)').count(),0);
const runningStatus=page.locator('[data-execution-case=c0] button.status');
await expectPreview('c0');
await caseRow('c48').click();
await expectPreview('c0');
assert.equal((await scroller.boundingBox()).width,list.width);
assert.equal(await runningStatus.textContent(),'Running');
await page.waitForFunction(()=>document.querySelector('[data-execution-case=c0] button.status')?.textContent.startsWith('IDLE: '));
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'heartbeat'})}));
await page.waitForTimeout(1100);
assert.ok(Number((await runningStatus.textContent()).match(/^IDLE: (\d+)s$/)?.[1])>=4);
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'log',text:'2026-12-08T01:30:12Z - INFO - Fixture activity'})}));
await page.waitForFunction(()=>document.querySelector('[data-execution-events] tr:last-child td:last-child')?.textContent==='Fixture activity');
assert.deepEqual(await page.locator('[data-execution-events] tr:last-child td').allTextContents(),['09:30:12','Fixture activity']);
await page.waitForFunction(()=>document.querySelector('[data-execution-case=c0] button.status')?.textContent==='Running');
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'input_required',text:'Confirm fixture step'})}));await page.locator('[data-execution-input] input').waitFor();await page.locator('[data-execution-input] input').fill('yes');await page.locator('[data-execution-input] button').click();await page.locator('[data-execution-input] form').waitFor({state:'detached'});assert.equal(writes.at(-1).path,'/api/input');assert.ok(await page.locator('.execution-log-pane').isVisible());
a.testcases.find(c=>c.id==='c0').status='Passed';completed.push('c0');session=null;
assert.equal(a.execution_active,true);assert.equal(stopped,false);
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'end'})}));
await page.waitForFunction(()=>window.streams.length===2);
assert.equal(writes.filter(w=>w.path==='/api/run').at(-1).body.testcase_id,'c4');
await expectPreview('c4');
await page.locator('#execution-filter').selectOption('operator');
assert.equal(await caseRow('c4').count(),0);
await caseRow('c1').focus();
await expectPreview('c4');
await page.locator('#execution-filter').selectOption('automatic');
assert.equal(await page.locator('[data-action=execution-select-none]').isDisabled(),true);
// Reconnect while the second worker is live and verify completed cases are skipped.
await page.evaluate(()=>window.streams.at(-1).onerror());await page.locator('[data-action=resume]').waitFor();await page.locator('[data-action=resume]').click();await page.waitForFunction(()=>window.streams.length===3);
a.testcases.find(c=>c.id==='c4').status='Passed';completed.push('c4');session=null;
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'end'})}));await page.waitForFunction(()=>window.streams.length===4);
assert.deepEqual(writes.filter(w=>w.path==='/api/run').map(w=>w.body.testcase_id),['c0','c4','c5']);
await expectPreview('c5');
await Promise.all([page.waitForResponse(r=>r.url().endsWith('/tasks/a/execution/stop')),toolbar.getByRole('button',{name:'Stop',exact:true}).click()]);
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'end'})}));await page.waitForFunction(()=>document.querySelector('.execution-toolbar [data-action=run]') && !document.querySelector('.execution-toolbar [data-action=run]').disabled);
await expectPreview('c49');
assert.deepEqual(cases.filter(c=>c.selected).map(c=>c.id),selectedBeforeRun);
assert.equal(selectionWrites(),writesBeforeRun);
assert.equal(writes.filter(w=>w.path==='/api/run').length,3);
const statusStyles=await page.locator('.execution-case-table button.status').evaluateAll(buttons=>buttons.map(b=>{
 const css=getComputedStyle(b),box=b.getBoundingClientRect();
 return [box.width,box.height,css.fontSize,css.fontWeight,css.alignItems,css.justifyContent,b.closest('tr').getBoundingClientRect().height];
}));
assert.ok(statusStyles.length>0);
for(const style of statusStyles)assert.deepEqual(style,[68,20,'11px','600','center','center',28]);
await selectRow('c0');await page.locator('.execution-toolbar [data-action=run]').click();await page.waitForFunction(()=>window.streams.length===5);assert.deepEqual(selection,['c0']);
await Promise.all([page.waitForResponse(r=>r.url().endsWith('/tasks/a/execution/stop')),page.locator('[data-action=stop]').click()]);await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'end'})}));await page.waitForFunction(()=>document.querySelector('.execution-toolbar [data-action=run]') && !document.querySelector('.execution-toolbar [data-action=run]').disabled);
// A second browser can read the current session without taking over the queue.
const writesBeforeWatching=writes.length;
b.execution_active=true;b.activity={session_id:'peer',case_id:'c0'};b.testcases[0].status='Running';
await page.locator('#execution-task-select').selectOption('b');
await page.waitForFunction(()=>window.streams.length===6);
assert.equal(await page.locator('[data-execution-events] tr').count(),0);
assert.equal(await page.locator('[data-execution-live-empty]').isVisible(),true);
assert.equal(await page.locator('[data-execution-export]').isDisabled(),true);
await page.evaluate(()=>window.streams.at(-1).onmessage({data:JSON.stringify({type:'log',text:'Watching this session'})}));
await page.waitForFunction(()=>document.querySelector('[data-execution-events]')?.textContent.includes('Watching this session'));
const [peerLog]=await Promise.all([page.waitForEvent('download'),page.locator('[data-execution-export]').click()]);
assert.equal(await exportedLogRaw(peerLog),'Watching this session\n');
await page.evaluate(()=>{const source=window.streams.at(-1);source.onopen();source.onmessage({data:JSON.stringify({type:'log',text:'Watching this session'})});});
await page.waitForTimeout(180);
assert.equal(await page.locator('[data-execution-events] tr').count(),1);
assert.equal(writes.length,writesBeforeWatching);
for(const width of [1440,1920]){await page.setViewportSize({width,height:900});for(const theme of ['light','dark']){await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);const bounds=await page.locator('.execution-case-scroll').boundingBox();assert.ok(bounds.height>100 && bounds.y+bounds.height<=900);}}
assert.deepEqual(errors,[]);console.log('PASS: filters, visible selection/run scope, global lock/unlock, single/batch start, toolbar-only controls, Task stop cancels queue, reconnect skips completed cases, input prompt, stable ownership, revision conflict, dirty cancel, dialogs, sticky controls, desktop light/dark. All APIs simulated; no DUT.');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
