const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {exportedLogRaw}=require('./execution_log_download.cjs');
const {chromium}=require('C:/Users/david.huang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],writes=[];
page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});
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
 else if(pathname.includes('/testcases/')&&pathname.endsWith('/execution/stop')){const row=a.testcases.find(c=>c.id===pathname.split('/')[5]);assert.equal(body.session_id,session);assert.equal(row.status,'Running');row.status='TBD';completed.push(row.id);session=null;}
 else if(pathname.endsWith('/execution/stop')){stopped=true;session=null;a.testcases.find(c=>c.status==='Running').status='Block';}
 else if(pathname.endsWith('/execution/finish')){a.execution_active=false;}
 else if(pathname.endsWith('/execution'))data={execution_active:task.execution_active,testcase_ids:selection,execution_token:'token',session_id:session,stop_requested:stopped,completed_testcase_ids:completed};
 else if(pathname.startsWith('/api/'))data={};
 else{await route.fulfill({body:fs.readFileSync(path.resolve(__dirname,'../static',pathname==='/'?'index.html':pathname.slice(1))),contentType:pathname.endsWith('.js')?'application/javascript':pathname.endsWith('.css')?'text/css':'text/html'});return;}
 await route.fulfill({json:pathname.endsWith('/logs')?data:JSON.parse(JSON.stringify(data,(key,value)=>['log_text','result'].includes(key)?undefined:value))});
});
await page.goto('http://controls.test/#/execution');await page.locator('.execution-case-row').first().waitFor();

await Promise.all([page.waitForResponse(r=>r.url().endsWith('/selection')),page.locator('[data-execution-case=c0] [data-execution-select]').check()]);
await page.locator('.execution-toolbar [data-action=run]').click();
await page.waitForFunction(()=>window.streams.length===1);
await page.locator('.execution-log-pane').waitFor();
await page.locator('[data-execution-case=c1]').focus();
assert.equal(await page.locator('[data-execution-log-case]').textContent(),cases[0].tc_name);
// Match the incident's 75,483 lines / ~4.6 MB without retaining DUT evidence.
const log=Array.from({length:75483},(_,i)=>'Record '+i+' '+'.'.repeat(48)).join('\n');
const firstLine=log.slice(0,log.indexOf('\n'));
await page.evaluate(text=>window.streams[0].onmessage({data:JSON.stringify({type:'log',text})}),firstLine);
await page.waitForFunction(()=>document.querySelector('[data-execution-events] tr')!==null);
const liveNotice=page.locator('[data-execution-log-notice]');
const noticeText=await liveNotice.innerText();
assert.equal(noticeText,'Live');
assert.equal(await page.locator('[data-execution-export]').getAttribute('title'),'Export log so far');
assert.equal(await liveNotice.isVisible(),true);
assert.equal(await page.locator('[data-execution-live-qualifier]').count(),0);
const liveHeader=page.locator('[data-execution-live] thead');
if(await liveHeader.count()){
 const box=await liveHeader.boundingBox();
 assert.ok(!box||box.height<=1,'Live events have no visible column heading row');
}
async function assertLogFont(node,expectedSize){
 const [size,height,family]=await node.evaluate(el=>{
  const css=getComputedStyle(el);return [css.fontSize,css.lineHeight,css.fontFamily];
 });
 assert.equal(size,expectedSize);assert.equal(height,'20px');assert.match(family,/monospace/i);
}
await assertLogFont(page.locator('[data-execution-events] td').first(),'12px');
await assertLogFont(page.locator('[data-execution-events] td').nth(1),'13px');
const result=await Promise.race([page.evaluate(async log=>{
 let beats=0,last=performance.now(),maxGap=0;
 const timer=setInterval(()=>{const now=performance.now();maxGap=Math.max(maxGap,now-last);last=now;beats++;},50),start=performance.now();
 const lines=log.split('\n');
 for(let i=1;i<lines.length;i++){
  window.streams[0].onmessage({data:JSON.stringify({type:'log',text:lines[i]})});
  if(i%100===0)await new Promise(r=>setTimeout(r,0));
 }
 await new Promise(r=>setTimeout(r,200));
 clearInterval(timer);return {ms:performance.now()-start,beats,maxGap};
},log),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Renderer unresponsive: log replay exceeded 15 seconds')),15000);timer.unref();})]);
assert.ok(result.ms<10000,JSON.stringify(result));assert.ok(result.maxGap<1000,JSON.stringify(result));
const rows=page.locator('[data-execution-events] tr');
assert.equal(await rows.count(),100);
assert.equal(await rows.last().locator('td').last().innerText(),log.split('\n').at(-1));
const cellText=()=>rows.evaluateAll(items=>items.map(row=>[...row.cells].map(td=>td.textContent)));
const liveTail=await cellText();
assert.ok(liveTail.every(row=>row.length===2));
assert.deepEqual(liveTail.map(row=>row[1]),log.split('\n').slice(-100));
assert.equal(await page.locator('[data-execution-live-empty]').isVisible(),false);
assert.equal(await liveNotice.innerText(),noticeText);
const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-execution-export]').click()]);
assert.equal(await exportedLogRaw(download),log+'\n');
cases[0].log_text=log+'\n';cases[0].status='Passed';session=null;
await page.evaluate(()=>window.streams[0].onmessage({data:JSON.stringify({type:'end'})}));
await page.waitForFunction(()=>document.querySelector('.execution-toolbar [data-action=run]') && !document.querySelector('.execution-toolbar [data-action=run]').disabled);
assert.equal(await page.locator('[data-execution-log-case]').textContent(),cases[0].tc_name);
await page.locator('[data-execution-case=c1]').focus();
await page.waitForFunction(()=>document.querySelector('[data-execution-events] td:last-child')?.textContent==='Evidence 1');
await page.locator('[data-execution-case=c0]').focus();
await page.waitForFunction(()=>document.querySelectorAll('[data-execution-events] tr').length===100);
assert.deepEqual(await cellText(),liveTail);
assert.equal(await liveNotice.innerText(),'Latest 100 events');
assert.equal(await page.locator('[data-execution-export]').getAttribute('title'),'Export full log');
assert.equal(await page.locator('[data-execution-log],[data-execution-log-previous],[data-execution-log-next]').count(),0);
const [savedDownload]=await Promise.all([page.waitForEvent('download'),page.locator('[data-execution-export]').click()]);
assert.equal(await exportedLogRaw(savedDownload),log+'\n');
await page.locator('[data-execution-case=c1]').focus();
await page.waitForFunction(()=>document.querySelector('[data-execution-events] td:last-child')?.textContent==='Evidence 1');
assert.deepEqual(await cellText(),[['—','Evidence 1']]);
assert.equal(await liveNotice.isVisible(),true);
assert.equal(await liveNotice.innerText(),'1 event');
await assertLogFont(rows.first().locator('td').first(),'12px');
await assertLogFont(rows.first().locator('td').last(),'13px');
assert.deepEqual(errors,[]);console.log('PASS: large live/saved logs, responsive heartbeat, full export, completion, preview switching',result);
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
