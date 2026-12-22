const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage,saveProjectSkus}=require('./isolated_browser_page.cjs');

test('Both Scope pickers toggle independently, select descendants and save only checked cases',async t=>{
  const page=await isolatedBrowserPage(t);
  page.setDefaultTimeout(5000);
  page.on('dialog',d=>d.accept());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  async function post(url,data){
    const r=await page.request.post(url,{data});assert.ok(r.ok(),await r.text());return r.json();
  }
  await post('/api/create_project',{project:'Scope Picker'});
  await saveProjectSkus(page,'Scope Picker');
  const {plan_id}=await post('/api/create_plan',{project:'Scope Picker',sku_id:'a',plan_name:'Plan'});
  const {projects}=await (await page.request.get('/api/projects')).json();
  const folder=await post('/api/plans/'+plan_id+'/folders',{name:'Redfish'});
  const nested=await post('/api/plans/'+plan_id+'/folders',{name:'Power',parent_id:folder.id});
  await post('/api/plans/'+plan_id+'/folders',{name:'Empty'});
  const cases=[];
  for(const name of ['A','B']){
    const repo=await post('/api/repository/testcases',{source:"TEST_CASE = {'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name':'"+name+"'}\ndef run(ctx): pass\n"});
    const result=await post('/api/plans/'+plan_id+'/import-cases',{kind:'case',source_type:'repository',case_ids:[repo.id],target_folder_id:nested.id});
    cases.push(result.added[0].id);
  }
  const task=await post('/api/tasks',{plan_id,sku_id:'a',name:'Scope Task',setup:{start_date:'2026-12-10',end_date:'2026-12-10'}});
  const presentation=[];
  for(const mode of ['info','execution']){
    await post('/api/tasks/'+task.id+'/testcases/import',{testcases:[]});
    await page.goto('/#/project/'+projects[0].id+'/plan/'+plan_id+'/task/'+task.id+'/execution');
    // Programmatic drawer access must wait for initial navigation to finish.
    if(mode==='info')await page.locator('#workspace[aria-busy="false"]').waitFor();
    if(mode==='execution'){
      await page.goto('/#/execution');
      await page.locator('#execution-task-select').selectOption(task.id);
    }
    async function openScope(){
      if(mode==='info')return page.evaluate(id=>TaskInfoDrawer.open(id,'scope'),task.id);
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.locator('[data-action="execution-scope"]').click();
    }
    await openScope();
    const dialog=page.locator(mode==='info'?'dialog.task-info-drawer:modal':'dialog.execution-dialog:modal');
    const tree=dialog.locator('.scope-picker');
    const a=tree.getByRole('checkbox',{name:'Include A',exact:true});
    const b=tree.getByRole('checkbox',{name:'Include B',exact:true});
    const group=tree.getByRole('checkbox',{name:'Include folder Redfish',exact:true});
    const root=tree.getByRole('checkbox',{name:'Include folder Plan',exact:true});
    const child=tree.getByRole('checkbox',{name:'Include folder Power',exact:true});
    const empty=tree.getByRole('checkbox',{name:'Include folder Empty',exact:true});
    async function expectState(box,state){
      assert.deepEqual(await box.evaluate(el=>[el.checked,el.indeterminate,el.getAttribute('aria-checked')]),
        [state==='true',state==='mixed',state],mode);
        if(state==='mixed')assert.deepEqual(await box.evaluate(el=>{
          const css=getComputedStyle(el),mark=getComputedStyle(el,'::after');
          return [css.borderRadius,css.backgroundColor,mark.width,mark.height,mark.backgroundColor];
        }),['4px','rgb(69, 100, 137)','9px','2px','rgb(255, 255, 255)'],mode);
    }
    async function expectBranch(state){
      for(const box of [root,group,child])await expectState(box,state);
      assert.ok(await empty.isDisabled());await expectState(empty,'false');
    }
    await a.waitFor();
    await root.check();await expectBranch('true');
    await group.uncheck();await expectBranch('false');
    await b.check();await expectBranch('mixed');
    await group.press('Space');await expectBranch('true');
    await child.uncheck();await expectBranch('false');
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
    await expectBranch('mixed');
    const arrow=groupRow.locator('button');
    const g=await group.boundingBox();
    await page.mouse.click(g.x+g.width+2,end.y+1);
    assert.equal(await arrow.getAttribute('aria-expanded'),'false');
    await expectState(group,'mixed');await expectState(root,'mixed');
    await arrow.press('Enter');
    await expectBranch('mixed');
    await b.press('Space');assert.equal(await b.isChecked(),true);
    await b.press('Space');assert.equal(await b.isChecked(),false);
    await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(0,0);
    const color=box=>box.locator('xpath=ancestor::td').evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(await color(a),await color(b),'Checking does not tint a row');
    await a.hover();assert.notEqual(await color(a),await color(b));
    const cell=a.locator('xpath=ancestor::td');
    assert.equal(await cell.evaluate(el=>getComputedStyle(el).borderWidth),'0px');
    if(mode==='info'){
      await dialog.locator('[data-drawer-save]').click();
      await page.waitForFunction(()=>document.querySelector('[data-drawer-save]')?.disabled);
      await dialog.locator('[data-drawer-close]').click();
    }else{
      const settings=page.getByRole('button',{name:'Settings',exact:true});
      const trigger=await settings.elementHandle();
      const save=dialog.locator('button[type=submit]');
      const importPath='**/api/tasks/'+task.id+'/testcases/import';
      await page.route(importPath,route=>route.fulfill({status:409,json:{error:'Scope locked'}}),{times:1});
      await save.click();
      await dialog.getByText('Scope locked',{exact:true}).waitFor();
      assert.ok(await a.isChecked() && !await b.isChecked());
      assert.ok(await save.isEnabled());

      // Hold the first read after the successful write, not a fixed time delay.
      let release;
      const gate=new Promise(resolve=>release=resolve);
      const summaryPath='**/api/tasks/'+task.id+'/summary';
      const pending=page.waitForRequest(summaryPath);
      await page.route(summaryPath,async route=>{
        await gate;
        await route.continue();
      },{times:1});
      await save.click();
      try{
        await pending;
        assert.ok(await dialog.isVisible(),'Scope must stay open until the saved Task is ready');
        assert.ok(await save.isDisabled() && await a.isDisabled());
      }finally{release();}
      await dialog.waitFor({state:'detached'});
      assert.ok(await trigger.evaluate(el=>el===document.activeElement),'Return focus to the original Settings button');
      await settings.press('Enter');
      assert.ok(await page.locator('.execution-case-table [data-execution-case="'+cases[0]+'"]').isVisible());
      await page.locator('[data-action="execution-scope"]').click();
    }
    const saved=await (await page.request.get('/api/tasks/'+task.id+'/summary')).json();
    assert.deepEqual(saved.testcases.map(c=>c.id),[cases[0]]);
    if(mode==='info')await openScope();
    await expectBranch('mixed');
    assert.ok(await a.isChecked());assert.ok(!await b.isChecked());
    if(mode==='info')await dialog.locator('[data-drawer-close]').click();
    else{
      // A failed refresh after a committed save must not repeat the import.
      let imports=0;
      await page.route('**/api/tasks/'+task.id+'/testcases/import',async route=>{
        imports++;
        await page.route('**/api/tasks/'+task.id+'/summary',r=>r.fulfill({
          status:503,json:{error:'Task temporarily unavailable'}
        }),{times:1});
        await route.continue();
      });
      await b.check();
      await dialog.getByRole('button',{name:'Save',exact:true}).click();
      await dialog.getByText(/Scope saved.*Task temporarily unavailable/).waitFor();
      assert.ok(await a.isDisabled() && await b.isDisabled());
      await dialog.getByRole('button',{name:'Retry refresh'}).click();
      await dialog.waitFor({state:'detached'});
      assert.equal(imports,1);
      assert.equal(await page.locator('.execution-case-table [data-execution-case]').count(),2);
    }
  }
  assert.deepEqual(presentation[0],presentation[1],'Both Scope pickers share the same geometry');
  assert.deepEqual(errors,[]);
});
