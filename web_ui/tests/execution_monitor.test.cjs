const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

test('Execution pins, whole-Task counts and cross-Task evidence navigation',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1024,height:740}});
  page.setDefaultTimeout(6000);
  const errors=[],writes=[],logs=[];
  page.on('pageerror',e=>errors.push(e.message));
  function task(id,name,statuses){
    return {id,name,task_type:'Test',plan_id:id,project_id:id,project_name:'Project '+id,sku_name:'BMC',
      execution_active:statuses.includes('Running'),
      setup:{fw_package:[{component:'BMConf',version:'2.0'},{component:'1BMC',version:'1.1'}]},
      testcases:statuses.map((status,i)=>({id:'case'+i,tc_name:'RF-01-00'+i+' Example '+i,
        status,selected:i===0&&id==='a',automation:i===2?'manual':'automatic',script_kind:'single',
        folder_id:'folder',duration_ms:status==='TBD'?null:1000*(i+1)}))};
  }
  const tasks=[task('a','Test-LAB9001BMC-004',['Passed','C-PASS','Failed','Block','TBD']),
    task('b','Test-LAB9002BMC-001',['Passed','Running','TBD']),task('c','Test-LAB9003BMC-002',['Passed'])];
  tasks[2].setup={};
  const projects=tasks.map(a=>({id:a.id,name:a.project_name,plans:[{id:a.id,name:'Plan '+a.id,
    folders:[{id:'folder',name:'Service Root',parent_id:null,position:0}],tasks:[a],testcases:a.testcases}]}));
  let failing='';
  await page.route('http://monitor.test/**',route=>{
    const req=route.request(),url=new URL(req.url()).pathname;
    if(req.method()!=='GET')writes.push(url);
    if(!url.startsWith('/api/'))return route.fulfill({path:path.join(__dirname,'../static',url==='/'?'index.html':url.slice(1))});
    if(url.endsWith('/logs')){
      logs.push(url);
      return route.fulfill({json:require('./execution_preview_fixture.cjs').preview(url,'Operation '+url)});
    }
    if(url.endsWith('/summary')){
      const id=url.split('/')[3];
      if(failing===id)return route.fulfill({status:503,json:{error:'Unavailable'}});
      return route.fulfill({json:tasks.find(a=>a.id===id)});
    }
    return route.fulfill({json:url==='/api/tasks'?{tasks}:{projects}});
  });
  await page.goto('http://monitor.test/#/execution');
  const rows=page.locator('.execution-results');
  const order=()=>rows.evaluateAll(items=>items.map(el=>el.dataset.monitorTask));
  const pin=page.getByRole('button',{name:'Add to List'});
  const go=async id=>{
    await page.locator('#execution-task-select').selectOption(id);
    await page.locator('#execution-panel[data-execution-task-id='+id+']').waitFor();
  };
  const a=page.locator('[data-monitor-task=a]'),b=page.locator('[data-monitor-task=b]');
  await a.waitFor();
  assert.deepEqual(await order(),['a']);
  assert.match(await page.locator('.execution-task-details').innerText(),/Project a.*BMC.*1\.1 \/ 2\.0/s);
  const style=el=>el.evaluate(node=>{const s=getComputedStyle(node);return [s.backgroundColor,s.borderWidth,s.color];});
  const before=await style(pin);
  await pin.hover();
  assert.deepEqual(await style(pin),before);
  assert.deepEqual(before.slice(0,2),['rgba(0, 0, 0, 0)','0px']);
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'),'true');
  await page.locator('[data-execution-folder=folder] button').click();
  await page.locator('#execution-filter').selectOption('automatic');
  assert.equal(await a.locator('.monitor-state').innerText(),'Stop');
  assert.match(await a.locator('.monitor-progress').innerText(),/4 \/ 5\s+80%/);
  assert.equal(await a.locator('.execution-duration strong').innerText(),'00:00:10');
  assert.deepEqual(await a.locator('.monitor-count b').allTextContents(),Array(5).fill('1'));
  await go('b');
  assert.deepEqual(await order(),['b','a']);
  assert.match(await b.locator('.monitor-progress').innerText(),/1 \/ 3\s+33%/);
  assert.equal(await b.locator('.tbd b').innerText(),'1');
  await pin.click();
  await go('c');
  await page.reload();
  await b.locator('.monitor-state').waitFor();
  await a.locator('.monitor-state').waitFor();
  assert.deepEqual(await order(),['c','a','b']);
  assert.deepEqual(await rows.locator('.monitor-state').allTextContents(),['Complete','Stop','Running']);
  assert.match(await page.locator('.execution-task-details').innerText(),/— \/ —/);
  for(const kind of ['c-pass','failed','block','tbd']){
    const empty=rows.first().locator('.'+kind),positive=a.locator('.'+kind);
    for(const hover of [false,true]){
      if(hover)await empty.hover();
      const zero=await style(empty.locator('.monitor-icon'));
      if(hover)await positive.hover();
      assert.deepEqual(await style(positive.locator('.monitor-icon')),zero);
    }
  }
  const dialog=page.locator('.execution-matches-dialog');
  await rows.first().locator('.failed').click();
  await dialog.getByText('No matching test cases.').waitFor();
  await dialog.getByRole('button',{name:'Close'}).click();
  logs.length=0;
  for(const [kind,label,index] of [['c-pass','C-PASS',1],['block','Block',3],['tbd','NR',4],['failed','FAIL',2]]){
    await a.locator('.'+kind).click();
    assert.equal(await dialog.locator('h2').innerText(),label+'．'+tasks[0].name);
    assert.equal(await dialog.locator('.plan-list-code').innerText(),'RF-01-00'+index);
    const link=dialog.getByRole('button',{name:'Example '+index});
    await link.waitFor();
    assert.deepEqual(await order(),['c','a','b']);
    assert.deepEqual(logs,[]);
    if(index===2)await link.click();
    else await dialog.getByRole('button',{name:'Close'}).click();
  }
  await page.getByText('Operation /api/tasks/a/testcases/case2/logs',{exact:true}).waitFor();
  assert.deepEqual(await order(),['a','b']);
  assert.equal(await page.locator('#execution-filter').inputValue(),'all');
  assert.equal(await page.locator('[data-execution-case=case2]').getAttribute('aria-current'),'true');
  assert.equal(await page.locator('[data-action=execution-report-preview]').getAttribute('data-id'),'case2');
  assert.ok(await page.locator('[data-execution-case=case0] input').isChecked());
  assert.ok(!await page.locator('[data-execution-case=case2] input').isChecked());
  await pin.click();
  assert.deepEqual(await order(),['a','b']);
  await b.locator('.monitor-name').click();
  await page.locator('#execution-panel[data-execution-task-id=b]').waitFor();
  assert.deepEqual(await order(),['b']);
  await b.locator('.tbd').click();
  await dialog.getByRole('button',{name:'Example 2'}).click();
  await page.getByText('Operation /api/tasks/b/testcases/case2/logs',{exact:true}).waitFor();
  // A background refresh must not pull the preview back to the running Case.
  const refresh=page.waitForResponse(res=>res.url().endsWith('/tasks/b/summary'));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await refresh;
  await page.locator('[data-execution-case=case2][aria-current=true]').waitFor();
  await page.locator('[data-execution-case=case1]').click();
  await page.locator('[data-execution-case=case1][aria-current=true]').waitFor();
  failing='b';
  await go('c');
  await b.getByText('Summary unavailable').waitFor();
  assert.deepEqual(await order(),['c','b']);
  tasks.splice(1,1);
  await page.reload();
  await rows.first().waitFor();
  assert.deepEqual(await order(),['c']);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
});
