const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage}=require('./isolated_browser_page.cjs');

test('Execution checkbox picker preserves selection, preview and exact Run scope',async t=>{
  const page=await isolatedBrowserPage(t);page.setDefaultTimeout(5000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  async function post(url,data){
    const r=await page.request.post(url,{data});assert.ok(r.ok(),await r.text());return r.json();
  }
  await post('/api/create_project',{project:'Execution Picker'});
  const {plan_id}=await post('/api/create_plan',{project:'Execution Picker',plan_name:'Plan'});
  const folder=await post('/api/plans/'+plan_id+'/folders',{name:'Redfish'});
  const cases=[];
  for(const name of ['A','B']){
    const repo=await post('/api/repository/testcases',{source:"TEST_CASE = {'name':'"+name+"'}\ndef execute(client, context=None): pass\n"});
    const copied=await post('/api/plans/'+plan_id+'/import-cases',{kind:'case',source_type:'repository',case_ids:[repo.id],target_folder_id:folder.id});
    cases.push(copied.added[0].id);
  }
  const task=await post('/api/tasks',{plan_id,name:'Picker Task',setup:{start_date:'2026-12-10',end_date:'2026-12-10'}});
  await post('/api/tasks/'+task.id+'/testcases/import',{testcases:cases});
  const settings=await page.request.put('/api/tasks/'+task.id+'/settings',{data:{host:'https://example.invalid',username:'test',password:'test'}});
  assert.ok(settings.ok(),await settings.text());
  await page.goto('/#/execution');
  const table=page.locator('.execution-case-table');
  const a=table.getByRole('checkbox',{name:'Select A',exact:true}),b=table.getByRole('checkbox',{name:'Select B',exact:true});
  const group=table.getByRole('checkbox',{name:'Select folder Redfish',exact:true});
  const clear=page.locator('[data-action=execution-select-none]');
  await a.waitFor();await clear.click();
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
  await b.uncheck();assert.equal(await group.isChecked(),true);
  const g=await group.boundingBox();
  await page.mouse.click(g.x+g.width+1,r.y+1);
  assert.equal(await row.locator('.execution-disclosure').getAttribute('aria-expanded'),'false');
  await row.locator('.execution-disclosure').press('Enter');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await b.press('Space');assert.equal(await b.isChecked(),true);
  await b.press('Space');assert.equal(await b.isChecked(),false);
  await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(page.viewportSize().width-2,4);
  const color=box=>box.locator('xpath=ancestor::td').evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.equal(await color(a),await color(b));
  await b.hover();assert.notEqual(await color(a),await color(b));
  await b.focus();
  await page.waitForFunction(()=>document.querySelector('[data-execution-log-case]')?.textContent==='B');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await b.locator('xpath=ancestor::tr').locator('[data-action=execution-annotation]').click();
  await page.locator('.execution-dialog:modal').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  let runIds;
  await page.route('**/api/tasks/'+task.id+'/execution/start',route=>{
    runIds=route.request().postDataJSON().testcase_ids;
    return route.fulfill({status:409,json:{error:'Test intercepted Run before execution'}});
  });
  await page.locator('[data-action=run]').click();
  await page.locator('#toast-popup [role=alert]').waitFor();
  assert.deepEqual(runIds,[cases[0]]);
  await page.reload();await a.waitFor();
  assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),false);
  await page.route('**/api/tasks/'+task.id+'/summary',async route=>{
    const response=await route.fetch(),data=await response.json();data.execution_active=true;
    await route.fulfill({response,json:data});
  });
  await page.reload();await a.waitFor();
  assert.equal(await a.isDisabled(),true);assert.equal(await b.isDisabled(),true);
  assert.deepEqual(errors,[]);
});
