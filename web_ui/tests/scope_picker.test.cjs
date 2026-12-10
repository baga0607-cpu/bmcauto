const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage}=require('./isolated_browser_page.cjs');

test('Both Scope pickers toggle independently, select descendants and save only checked cases',async t=>{
  const page=await isolatedBrowserPage(t);
  page.setDefaultTimeout(5000);
  page.on('dialog',d=>d.accept());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  async function post(url,data){
    const r=await page.request.post(url,{data});assert.ok(r.ok(),await r.text());return r.json();
  }
  await post('/api/create_project',{project:'Scope Picker'});
  const {plan_id}=await post('/api/create_plan',{project:'Scope Picker',plan_name:'Plan'});
  const {projects}=await (await page.request.get('/api/projects')).json();
  const folder=await post('/api/plans/'+plan_id+'/folders',{name:'Redfish'});
  const nested=await post('/api/plans/'+plan_id+'/folders',{name:'Power',parent_id:folder.id});
  const cases=[];
  for(const name of ['A','B']){
    const repo=await post('/api/repository/testcases',{source:"TEST_CASE = {'name':'"+name+"'}\ndef execute(client, context=None): pass\n"});
    const result=await post('/api/plans/'+plan_id+'/import-cases',{kind:'case',source_type:'repository',case_ids:[repo.id],target_folder_id:nested.id});
    cases.push(result.added[0].id);
  }
  const task=await post('/api/tasks',{plan_id,name:'Scope Task',setup:{start_date:'2026-12-10',end_date:'2026-12-10'}});
  const presentation=[];
  for(const mode of ['info','execution']){
    await post('/api/tasks/'+task.id+'/testcases/import',{testcases:[]});
    await page.goto('/#/project/'+projects[0].id+'/plan/'+plan_id+'/task/'+task.id+'/execution');
    if(mode==='info')await page.evaluate(id=>TaskInfoDrawer.open(id,'scope'),task.id);
    else {
      await page.goto('/#/execution');
      await page.locator('#execution-task-select').selectOption(task.id);
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.locator('[data-action="execution-scope"]').click();
    }
    const dialog=page.locator(mode==='info'?'dialog.task-info-drawer:modal':'dialog.execution-dialog:modal');
    const tree=dialog.locator('.scope-picker');
    const a=tree.getByRole('checkbox',{name:'Include A',exact:true});
    const b=tree.getByRole('checkbox',{name:'Include B',exact:true});
    const group=tree.getByRole('checkbox',{name:'Include folder Redfish',exact:true});
    await a.waitFor();
    presentation.push(await tree.evaluate(table=>{
      const row=table.querySelector('tr'),box=row.querySelector('input'),name=row.querySelector('.repository-folder-name,.execution-folder-name');
      return [box.getBoundingClientRect().x-row.getBoundingClientRect().x,box.offsetWidth,box.offsetHeight,row.offsetHeight,
        name.getBoundingClientRect().x-row.getBoundingClientRect().x,getComputedStyle(name).fontSize,getComputedStyle(row.cells[0]).borderWidth];
    }));
    for(const box of [a,b,group])assert.equal(await box.isVisible(),true);
    const x=await a.boundingBox();
    assert.equal((await group.boundingBox()).x,x.x,'Checkboxes align before indentation');
    await a.check();await b.check();await a.uncheck();
    assert.equal(await b.isChecked(),true);
    await dialog.locator('[data-scope-select]').click();
    await dialog.locator('[data-scope-select]').click();
    assert.equal(await a.isChecked(),false);assert.equal(await b.isChecked(),false);
    const groupRow=group.locator('xpath=ancestor::tr');
    const end=await groupRow.boundingBox();
    await page.mouse.click(end.x+end.width-2,end.y+1);
    assert.equal(await a.isChecked(),true);assert.equal(await b.isChecked(),true);
    await b.uncheck();
    assert.equal(await group.isChecked(),true,'Folder check persists after removing one child');
    const arrow=groupRow.locator('button');
    const g=await group.boundingBox();
    await page.mouse.click(g.x+g.width+2,end.y+1);
    assert.equal(await arrow.getAttribute('aria-expanded'),'false');
    assert.equal(await group.isChecked(),true);
    await arrow.press('Enter');
    await b.press('Space');assert.equal(await b.isChecked(),true);
    await b.press('Space');assert.equal(await b.isChecked(),false);
    await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(0,0);
    const color=box=>box.locator('xpath=ancestor::td').evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(await color(a),await color(b),'Checking does not tint a row');
    await a.hover();assert.notEqual(await color(a),await color(b));
    const cell=a.locator('xpath=ancestor::td');
    assert.equal(await cell.evaluate(el=>getComputedStyle(el).borderWidth),'0px');
    await dialog.locator(mode==='info'?'[data-drawer-save]':'button[type=submit]').click();
    if(mode==='info'){
      await page.waitForFunction(()=>document.querySelector('[data-drawer-save]')?.disabled);
      await dialog.locator('[data-drawer-close]').click();
    }else await dialog.waitFor({state:'detached'});
    const saved=await (await page.request.get('/api/tasks/'+task.id+'/summary')).json();
    assert.deepEqual(saved.testcases.map(c=>c.id),[cases[0]]);
  }
  assert.deepEqual(presentation[0],presentation[1],'Both Scope pickers share the same geometry');
  assert.deepEqual(errors,[]);
});
