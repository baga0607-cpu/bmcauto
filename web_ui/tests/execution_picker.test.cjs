const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage,saveProjectSkus}=require('./isolated_browser_page.cjs');

test('Execution checkbox picker preserves selection, preview and exact Run scope',async t=>{
  const page=await isolatedBrowserPage(t);page.setDefaultTimeout(5000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  async function post(url,data){
    const r=await page.request.post(url,{data});assert.ok(r.ok(),await r.text());return r.json();
  }
  await post('/api/create_project',{project:'Execution Picker'});
  await saveProjectSkus(page,'Execution Picker');
  const {plan_id}=await post('/api/create_plan',{project:'Execution Picker',sku_id:'a',plan_name:'Plan'});
  const folder=await post('/api/plans/'+plan_id+'/folders',{name:'Redfish'});
  const cases=[];
  for(const name of ['A','B']){
    const repo=await post('/api/repository/testcases',{source:"TEST_CASE = {'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name':'"+name+"'}\ndef run(ctx): pass\n"});
    const copied=await post('/api/plans/'+plan_id+'/import-cases',{kind:'case',source_type:'repository',case_ids:[repo.id],target_folder_id:folder.id});
    cases.push(copied.added[0].id);
  }
  const task=await post('/api/tasks',{plan_id,sku_id:'a',name:'Picker Task',setup:{start_date:'2026-12-10',end_date:'2026-12-10'}});
  await post('/api/tasks/'+task.id+'/testcases/import',{testcases:cases});
  const settings=await page.request.put('/api/tasks/'+task.id+'/settings',{data:{host:'https://example.invalid',username:'test',password:'test'}});
  assert.ok(settings.ok(),await settings.text());
  await page.goto('/#/execution');
  const table=page.locator('.execution-case-table');
  const a=table.getByRole('checkbox',{name:'Select A',exact:true}),b=table.getByRole('checkbox',{name:'Select B',exact:true});
  const group=table.getByRole('checkbox',{name:'Select folder Redfish',exact:true});
  const root=table.getByRole('checkbox',{name:'Select folder Plan',exact:true});
  async function expectFolders(state){
    for(const box of [root,group]){
      assert.deepEqual(await box.evaluate(el=>[el.checked,el.indeterminate,el.getAttribute('aria-checked')]),
        [state==='true',state==='mixed',state]);
    }
  }
  const clear=page.locator('[data-action=execution-select-none]');
  await a.waitFor();await clear.click();
  await root.check();await expectFolders('true');
  await group.uncheck();await expectFolders('false');
  const runCount=page.locator('[data-action=run] .execution-run-count');
  assert.equal(await runCount.innerText(),'0');
  await a.check();await expectFolders('mixed');
  await group.press('Space');await expectFolders('true');
  await clear.click();await expectFolders('false');
  const saved=async()=>((await (await page.request.get('/api/tasks/'+task.id+'/summary')).json()).testcases.filter(c=>c.selected).map(c=>c.id));
  await a.check();await b.check();await a.uncheck();
  await page.waitForFunction(()=>!document.querySelector('[data-action=run]').disabled);
  assert.deepEqual(await saved(),[cases[1]]);
  assert.equal((await a.boundingBox()).x,(await group.boundingBox()).x);
  await clear.click();
  const row=group.locator('xpath=ancestor::tr');
  const r=await row.boundingBox();
  await page.mouse.click(r.x+r.width-2,r.y+1);
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),true);
  await b.uncheck();await expectFolders('mixed');
  const g=await group.boundingBox();
  await page.mouse.click(g.x+g.width+1,r.y+1);
  assert.equal(await row.locator('.execution-disclosure').getAttribute('aria-expanded'),'false');
  await row.locator('.execution-disclosure').press('Enter');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await b.press('Space');assert.equal(await b.isChecked(),true);
  await b.press('Space');assert.equal(await b.isChecked(),false);
  await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(page.viewportSize().width-2,4);
  const color=box=>box.locator('xpath=ancestor::td').evaluate(el=>getComputedStyle(el).backgroundColor);
  const rowB=b.locator('xpath=ancestor::tr');
  const rowA=a.locator('xpath=ancestor::tr');
  const hit=await rowB.locator('.execution-case-check').boundingBox();
  const square=await b.boundingBox();
  assert.deepEqual([square.width,square.height,hit.width,hit.height],[17,17,32,26]);
  assert.deepEqual(await b.evaluate(el=>{
    const css=getComputedStyle(el);
    return [css.borderTopWidth,css.borderRadius];
  }),['1px','4px']);
  assert.equal(hit.x,(await rowB.boundingBox()).x);
  assert.ok(await rowB.locator('.execution-case-check').evaluate(el=>{
    const r=el.getBoundingClientRect();
    return [r.left+1,r.right-1].every(x=>[r.top+1,r.bottom-1].every(y=>el.contains(document.elementFromPoint(x,y))));
  }));
  await page.mouse.click(hit.x+1,hit.y+1);
  assert.ok(await b.isChecked());
  await page.mouse.click(hit.x+hit.width-1,hit.y+hit.height-1);
  assert.ok(!await b.isChecked());
  await page.mouse.click(hit.x+hit.width+1,hit.y+12);
  assert.ok(!await b.isChecked());
  assert.equal(await rowB.getAttribute('aria-current'),'true');
  await rowA.locator('.execution-case-name').click();
  assert.ok(await a.isChecked());
  await rowB.locator('td').first().click({position:{x:320,y:10}});
  await page.locator('#execution-filter').focus();
  assert.equal(await rowB.getAttribute('aria-current'),'true');
  assert.equal(await color(b),'rgb(198, 225, 245)');
  const captionWeight=row=>row.locator('.plan-case-caption').evaluate(el=>getComputedStyle(el).fontWeight);
  assert.equal(await captionWeight(rowB),'600');
  assert.equal(await captionWeight(rowA),'400');
  assert.equal(await rowB.locator('td').first().evaluate(el=>getComputedStyle(el).boxShadow),'none');
  await a.hover();assert.notEqual(await color(a),await color(b));
  assert.deepEqual(await saved(),[cases[0]]);
  assert.equal(await runCount.innerText(),'1');
  await b.focus();
  await page.waitForFunction(()=>document.querySelector('[data-execution-log-case]')?.textContent==='B');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await b.locator('xpath=ancestor::tr').locator('[data-action=execution-annotation]').click();
  await page.locator('.execution-dialog:modal').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await rowB.locator('[data-action=execution-annotation]').press('Enter');
  const dialog=page.locator('.execution-dialog:modal');
  await dialog.locator('[name=status]').selectOption('Block');
  await dialog.locator('[name=reason]').fill('Fixture unavailable');
  await dialog.locator('[type=submit]').click();
  await page.locator('.execution-results .block b').getByText('1',{exact:true}).waitFor();
  assert.equal(await page.locator('.execution-results .tbd b').innerText(),'1');
  assert.match(await rowB.locator('button.status.block').getAttribute('aria-label'),/^Result Annotation: Block · /);
  assert.equal(await page.locator('[data-execution-verdict]').innerText(),'Block');
  assert.equal(await runCount.innerText(),'1');
  let failLog=true;
  await page.route('**/testcases/'+cases[0]+'/logs?structured=preview',route=>failLog
    ?route.fulfill({status:503,json:{error:'Log not available'}})
    :route.fulfill({json:require('./execution_preview_fixture.cjs').preview(new URL(route.request().url()).pathname,'Retry complete')}));
  await rowA.locator('.execution-case-name').click();
  const retry=page.locator('[data-execution-log-retry]');
  await retry.waitFor();
  assert.equal(await page.locator('[data-step-list]').innerText(),'');
  failLog=false;
  await retry.click();
  await page.locator('[data-step-list]').getByText('Retry complete',{exact:true}).waitFor();
  assert.ok(await page.locator('[data-execution-log-error]').isHidden());
  let runIds;
  await page.route('**/api/tasks/'+task.id+'/execution/start',route=>{
    runIds=route.request().postDataJSON().testcase_ids;
    return route.fulfill({status:409,json:{error:'Test intercepted Run before execution'}});
  });
  await page.locator('[data-action=run]').click();
  await page.locator('#toast-popup [role=alert]').waitFor();
  assert.deepEqual(runIds,[cases[0]]);
  await page.reload();await a.waitFor();
  await expectFolders('mixed');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await page.route('**/api/tasks/'+task.id+'/summary',async route=>{
    const response=await route.fetch(),data=await response.json();data.execution_active=true;
    await route.fulfill({response,json:data});
  });
  await page.reload();await a.waitFor();
  assert.equal(await a.isDisabled(),true);assert.equal(await b.isDisabled(),true);
  await expectFolders('mixed');assert.ok(await root.isDisabled());
  assert.deepEqual(errors,[]);
});
