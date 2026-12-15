const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage}=require('./isolated_browser_page.cjs');
const {checkCommands}=require('./dialog_palette.cjs');

const S='secondary', P='primary', D='danger';
async function fixture(t,caseName='Palette case',planName='Palette Plan',testMethod,parameters){
  const page=await isolatedBrowserPage(t);
  page.setDefaultTimeout(4000);
  async function post(url,data){
    const res=await page.request.post(url,{data});
    assert.ok(res.ok(),await res.text());return res.json();
  }
  await post('/api/create_project',{project:'Palette'});
  const {plan_id}=await post('/api/create_plan',{project:'Palette',plan_name:planName});
  const {projects}=await (await page.request.get('/api/projects')).json();
  const project=projects.find(p=>p.name==='Palette');
  const definition={name:caseName,automation:'semi_automatic',modified_at:'2026-12-01T00:00:00+08:00',parameters:{value:{type:'string',description:'The expected value.',reference:'Read the release note.',default:'abc'}}};
  if(testMethod)definition.test_method=testMethod;
  if(parameters)definition.parameters=parameters;
  const source='TEST_CASE = '+JSON.stringify(definition).replace('"default":false','"default":False')+'\ndef execute(client, context=None): pass\n';
  const repo=await post('/api/repository/testcases',{source});
  const tc=await post('/api/plans/'+plan_id+'/repository/testcases',{repository_id:repo.id});
  const folder=await post('/api/plans/'+plan_id+'/folders',{name:'Folder'});
  const today=new Date().toISOString().slice(0,10);
  const task=await post('/api/tasks',{plan_id,name:'Palette Task',setup:{start_date:today,end_date:today}});
  await post('/api/tasks/'+task.id+'/testcases/import',{testcases:[tc.id]});
  const base='/#/project/'+project.id;
  const modal=page.locator('dialog[open]').last();
  const action=name=>page.locator('[data-action="'+name+'"]:visible').first().click();
  const menu=async name=>{
    if(name==='choose-import-source')await page.locator('[data-plan-folder=""] .repository-folder-name').click();
    const item=page.locator('[data-action="'+name+'"]');
    if(!await item.first().isVisible())await page.locator('.plan-manage summary').click();
    await action(name);
  };
  async function inspect(roles,view=modal){
    await checkCommands(page,view,roles);
  }
  return {page,base,modal,action,menu,inspect,repo,tc,project,plan_id,folder,task};
}

async function checkParameters(page,header){
  const button=header.getByRole('button',{name:'Parameters',exact:true});
  await button.waitFor();
  assert.equal(await button.innerText(),'Parameters');
  const colors=()=>button.evaluate(el=>{
    const style=getComputedStyle(el);
    return [style.backgroundColor,style.color,style.borderTopColor];
  });
  const white='rgb(255, 255, 255)',navy='rgb(69, 100, 137)';
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.mouse.move(page.viewportSize().width-2,1);
  assert.deepEqual(await colors(),[white,navy,navy]);
  await button.hover();
  assert.deepEqual(await colors(),[navy,white,navy]);
  await page.emulateMedia({reducedMotion:null});
  return button;
}

test('Parameter dialogs show the name, description, value and reference in source order',async t=>{
  const name='RF-01-005 Redfish Protocol Version';
  const description='The Redfish protocol version expected for this firmware.';
  const reference="In the 1BMC release note, find 'Redfish Specification <version> alignment'.";
  const {page,base,modal,repo,tc,task,action}=await fixture(t,name,'Parameter Plan',null,{
    expected_redfish_version:{type:'string',default:'',description,reference},
    check_alias:{type:'boolean',default:false,description:'',reference:''},
    retry_count:{type:'integer',default:0},
    delay:{type:'number',default:1.5}
  });
  async function check(readOnly,version){
    await modal.locator('input').first().waitFor();
    assert.equal(await modal.locator('h2').innerText(),'Parameters · '+name);
    assert.deepEqual(await modal.locator('.parameter-label').allTextContents(),
      ['Expected Redfish Version','Check Alias','Retry Count','Delay']);
    const fields=modal.locator('.parameter-field');
    assert.deepEqual(await fields.first().locator(':scope > *').evaluateAll(els=>els.map(e=>e.tagName)),['LABEL','P','INPUT','P']);
    assert.deepEqual(await modal.locator('.parameter-description').allTextContents(),[description]);
    assert.deepEqual(await modal.locator('.parameter-reference').allTextContents(),[reference]);
    assert.doesNotMatch(await modal.innerText(),/expected_redfish_version|· string|· boolean/);
    const input=modal.getByLabel('Expected Redfish Version',{exact:true});
    assert.equal(await input.isDisabled(),readOnly);
    assert.equal(await input.inputValue(),version);
    assert.equal(await modal.locator('button[type=submit]').count(),readOnly?0:1);
    return input;
  }
  await page.goto('/#/repository');
  await page.locator('[data-repository-id="'+repo.id+'"]').click();
  await action('view-parameters');await check(true,'');await action('repo-close');
  await page.goto(base+'/plans');
  await page.locator('[data-plan-case="'+tc.id+'"]').click();
  await action('plan-case-parameters');
  await (await check(false,'')).fill('1.17.0');
  await modal.getByLabel('Check Alias').check();
  await modal.getByRole('button',{name:'Save'}).click();
  await modal.waitFor({state:'hidden'});
  await page.goto('/#/execution');
  await page.locator('#execution-task-select').selectOption(task.id);
  await page.locator('[data-execution-case]').first().focus();
  await action('execution-parameters');await check(false,'1.17.0');
  assert.ok(await modal.getByLabel('Check Alias').isChecked());
  assert.equal(await modal.getByLabel('Retry Count').inputValue(),'0');
  assert.equal(await modal.getByLabel('Delay').inputValue(),'1.5');
  await page.keyboard.press('Escape');
});

async function checkToolbarTriangle(trigger,open){
  const icon=trigger.locator('.plan-folder-toggle-icon');
  const folder=trigger.page().locator('#repository-table .folder-collapse .plan-folder-toggle-icon').first();
  assert.equal(await icon.evaluate(el=>el.outerHTML),await folder.evaluate(el=>el.outerHTML));
  const box=await icon.boundingBox(),button=await trigger.boundingBox();
  assert.ok(box&&box.width===16&&box.height===16);
  assert.ok(box.x>button.x+button.width/2&&box.x+box.width<=button.x+button.width);
  assert.ok(Math.abs(box.y+box.height/2-button.y-button.height/2)<1);
  assert.equal(await icon.evaluate(el=>getComputedStyle(el).transform),open?'matrix(0, 1, -1, 0, 0, 0)':'none');
}

async function commandsByGroup(bar){
  return bar.getByRole('group').evaluateAll(groups=>groups.map(group=>[
    group.getAttribute('aria-label'),...Array.from(group.querySelectorAll('button'),button=>button.textContent)
  ]));
}

test('Plan header switches Project and SKU, and its toolbar acts on the selected scope',async t=>{
  const {page,base,plan_id,project,tc}=await fixture(t,'RF-01-005 Protocol Version');
  const infoUrl='/api/projects/'+project.id+'/information';
  const {revision,document:doc}=await (await page.request.get(infoUrl)).json();
  doc.skus=[{id:'rev-b',name:'Board B'}];
  assert.ok((await page.request.put(infoUrl,{data:{revision,document:doc}})).ok());
  assert.ok((await page.request.patch('/api/plans/'+plan_id+'/settings',{data:{name:'Palette Plan',sku_id:'rev-b'}})).ok());
  assert.ok((await page.request.post('/api/create_project',{data:{project:'Empty project'}})).ok());
  await page.goto(base+'/plans');
  await page.getByText('SKU · Board B',{exact:true}).waitFor();
  assert.equal(await page.locator('#plan-picker').evaluate(el=>getComputedStyle(el).fontSize),'15px');
  assert.equal(await page.locator('#plan-picker option').first().evaluate(el=>getComputedStyle(el).fontSize),'14px');
  const bar=page.locator('#plan-command-bar'), trigger=bar.locator('summary');
  assert.equal(await trigger.innerText(),'Toolbar');
  const search=page.getByRole('searchbox',{name:'Find Test Case'});
  const glass=page.locator('.plan-tree-search>svg');
  assert.equal(await search.evaluate(el=>getComputedStyle(el.closest('.plan-tools')).backgroundColor),'rgb(255, 255, 255)');
  assert.ok(await glass.isVisible());
  await search.fill('RF-01-005');
  assert.ok(await glass.isHidden());
  assert.equal(await search.evaluate(el=>el.matches(':placeholder-shown')),false);
  await search.fill('');
  assert.ok(await glass.isVisible());
  assert.equal(await search.evaluate(el=>el.matches(':placeholder-shown')),true);
  const caseTools=bar.getByRole('group',{name:'Test Case',exact:true});
  const row=page.locator('[data-plan-case="'+tc.id+'"]');
  await row.click();
  const fieldBox=await search.boundingBox(),toolbarBox=await trigger.boundingBox(),previewBox=await page.locator('#plan-step-preview').boundingBox();
  assert.ok(toolbarBox.x>=fieldBox.x+fieldBox.width);
  assert.ok(fieldBox.width>0&&fieldBox.width<=360);
  assert.equal(toolbarBox.width,120);
  assert.ok(toolbarBox.x+toolbarBox.width<previewBox.x);
  assert.ok(Math.abs(toolbarBox.y-previewBox.y)<=1);
  assert.ok(Math.abs(toolbarBox.y+toolbarBox.height/2-fieldBox.y-fieldBox.height/2)<=1);
  const top=(await row.boundingBox()).y;
  await trigger.hover();
  assert.equal((await row.boundingBox()).y,top);
  const treeBox=await page.locator('#plan-case-list').boundingBox();
  assert.deepEqual(await commandsByGroup(bar),[
    ['Plan','Add Plan','Edit Plan'],
    ['Organize','New Folder','Rename Folder','Sort','Delete'],
    ['Test Case','Import Case','Copy Case'],
    ['Version & View','Check Case Version','Show Python Code','Show Test Step'],
    ['History','Plan Activity Log','Case History']
  ]);
  assert.equal(await bar.getByRole('group',{name:'Organize'}).locator('[data-action="resort-plan-folder"] + [data-action="plan-selection-delete"]').count(),1);
  const menuBox=await bar.locator('.plan-commands').boundingBox();
  assert.ok(Math.abs(menuBox.x-treeBox.x)<=1);
  assert.ok(treeBox.y>=toolbarBox.y+toolbarBox.height);
  assert.deepEqual(await page.locator('#plan-step-preview').boundingBox(),previewBox);
  assert.equal(menuBox.width,800);
  assert.ok(menuBox.width>treeBox.width&&menuBox.width<treeBox.width+previewBox.width);
  assert.ok(Math.abs(menuBox.y-toolbarBox.y-toolbarBox.height)<=1);
  const groupBoxes=await Promise.all((await bar.getByRole('group').all()).map(group=>group.boundingBox()));
  for(const [i,box] of groupBoxes.entries()){
    assert.equal(box.y,groupBoxes[0].y);
    assert.ok(Math.abs(box.width-groupBoxes[0].width)<1,'toolbar columns have equal width');
    if(i>0){
      const previous=groupBoxes[i-1],gap=box.x-previous.x-previous.width;
      assert.ok(gap>=3.9&&gap<=14.1);
    }
    assert.ok(box.x+box.width<=menuBox.x+menuBox.width);
  }
  for(const group of await bar.getByRole('group').all()){
    const labels=await group.locator('strong,button:visible').evaluateAll(elements=>elements.map(el=>{
      const range=document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().left;
    }));
    assert.ok(labels.every(left=>Math.abs(left-labels[0])<=1),'command labels align with their group heading');
  }
  assert.ok(await caseTools.getByRole('button',{name:'Import Case'}).isDisabled());
  assert.ok(await bar.getByRole('button',{name:'Check Case Version'}).isEnabled());
  await page.mouse.move(1,1);
  await page.waitForFunction(()=>!document.querySelector('#plan-command-bar').open);
  const suffix=page.getByRole('button',{name:'Edit Name Suffix'});
  assert.ok(await suffix.locator('span').isVisible());
  await suffix.click();
  const dialog=page.getByRole('dialog').last();
  await dialog.getByLabel('Name Suffix').fill('Board B');
  await dialog.getByRole('button',{name:'Save'}).click();
  await page.locator('#plan-step-preview .plan-case-note').getByText('_Board B',{exact:true}).waitFor();
  assert.ok(await suffix.locator('span').isHidden());
  assert.ok(await suffix.locator('svg').isVisible());
  assert.equal(await page.locator('#plan-step-preview h2').innerText(),'Protocol Version');
  const nameBox=await page.locator('#plan-step-preview h2').boundingBox();
  assert.ok((await suffix.boundingBox()).y>=nameBox.y+nameBox.height-1);
  await suffix.click();
  await dialog.getByLabel('Name Suffix').fill('');
  await dialog.getByRole('button',{name:'Save'}).click();
  await suffix.locator('span').waitFor();
  assert.equal(await page.locator('.plan-case-note').innerText(),'');
  await page.locator('[data-plan-folder=""] .repository-folder-name').click();
  await trigger.hover();
  assert.ok(await caseTools.getByRole('button',{name:'Import Case'}).isEnabled());
  await trigger.press('Escape');
  assert.equal(await bar.evaluate(el=>el.open),false);
  assert.equal(await page.locator('#navigator [role=combobox]').count(),0);
  await page.getByRole('combobox',{name:'Search Projects'}).fill('Empty');
  await page.getByRole('option',{name:'Empty project'}).click();
  await page.getByText('No Test Plans',{exact:true}).waitFor();
  await trigger.hover();
  assert.ok(await bar.getByRole('button',{name:'Add Plan'}).isEnabled());
  assert.ok(await bar.getByRole('button',{name:'Edit Plan'}).isDisabled());
});

test('Plan toolbar has no tooltips and offers independent code and step commands',async t=>{
  const {page,base,tc,folder}=await fixture(t,'Preview case','Preview Plan',[{step_1:'Read the version'}]);
  await page.goto(base+'/plans');
  const bar=page.locator('#plan-command-bar'),trigger=bar.locator('summary');
  const preview=page.locator('#plan-step-preview .plan-step-scroll');
  const code=bar.getByRole('button',{name:'Show Python Code',exact:true});
  const step=bar.getByRole('button',{name:'Show Test Step',exact:true});
  const open=async()=>{
    await trigger.click();
    await code.waitFor();
    assert.ok(await step.isVisible());
    assert.equal(await bar.locator('[title],[data-tooltip],[role=tooltip]').count(),0);
    assert.equal(await bar.getByRole('button',{name:/^View (Code|Step)$/}).count(),0);
  };
  await page.locator('[data-plan-case="'+tc.id+'"]').click();
  await preview.getByText('Read the version',{exact:true}).waitFor();
  await checkParameters(page,page.locator('#plan-step-preview .case-preview-title'));
  await open();
  assert.equal(await bar.locator('[data-action=plan-case-parameters]').count(),0);
  assert.equal(await step.getAttribute('aria-pressed'),'true');
  for(let i=0;i<2;i++){
    await code.click();
    await preview.locator('pre').waitFor();
    assert.match(await preview.innerText(),/def execute/);
    await open();
    assert.equal(await code.getAttribute('aria-pressed'),'true');
    assert.equal(await step.getAttribute('aria-pressed'),'false');
  }
  for(let i=0;i<2;i++){
    await step.press('Enter');
    await preview.getByText('Read the version',{exact:true}).waitFor();
    assert.equal(await preview.locator('pre').count(),0);
    await open();
    assert.equal(await step.getAttribute('aria-pressed'),'true');
    assert.equal(await code.getAttribute('aria-pressed'),'false');
  }
  await trigger.press('Escape');
  await page.locator('[data-plan-folder="'+folder.id+'"] .repository-folder-name').click();
  await open();
  assert.ok(await code.isDisabled());
  assert.ok(await step.isDisabled());
});

test('Plan toolbar fits the workspace and folder selection only marks explicit rows',async t=>{
  const {page,base,folder,plan_id,tc}=await fixture(t);
  const plan='/api/plans/'+plan_id;
  const child=await page.request.post(plan+'/folders',{data:{name:'Nested',parent_id:folder.id}});
  assert.ok(child.ok(),await child.text());
  const nested=(await child.json()).id;
  const move=await page.request.post(plan+'/testcases/move',{data:{testcase_ids:[tc.id],folder_id:nested}});
  assert.ok(move.ok(),await move.text());
  await page.goto(base+'/plans');
  const tree=page.locator('#plan-case-list'),preview=page.locator('#plan-step-preview');
  const trigger=page.locator('#plan-command-bar summary');
  for(const width of [668,1024,1440,1920]){
    await page.setViewportSize({width,height:800});
    await trigger.waitFor();
    const field=await page.locator('#plan-search').boundingBox(),button=await trigger.boundingBox();
    const list=await tree.boundingBox(),right=await preview.boundingBox();
    assert.ok(Math.abs(field.y-right.y)<1&&Math.abs(button.y-right.y)<1);
    assert.ok(field.width>0&&(width>=1440?field.width===360:field.width<360));
    assert.equal(await page.locator('#plan-search').evaluate(el=>getComputedStyle(el,'::placeholder').opacity),width===668?'0':'1');
    assert.ok(await page.locator('.plan-tree-search>svg').isVisible());
    assert.equal(button.width,120);
    assert.ok(field.x+field.width<button.x&&button.x+button.width<right.x);
    assert.ok(list.y>=button.y+button.height);
    assert.ok(Math.abs(list.width/(list.width+right.width)-0.42)<0.001);
    assert.ok(Math.abs(list.y+list.height-right.y-right.height)<1);
    await checkToolbarTriangle(trigger,false);
    await trigger.hover();
    await checkToolbarTriangle(trigger,true);
    const box=await page.locator('.plan-commands').boundingBox();
    assert.deepEqual(await preview.boundingBox(),right);
    assert.deepEqual(await tree.boundingBox(),list);
    assert.ok(Math.abs(box.y-button.y-button.height)<1);
    assert.ok(Math.abs(box.width-Math.min(800,right.x+right.width-list.x-16))<=1);
    assert.ok(box.x+box.width<width);
    await trigger.press('Escape');
    await page.mouse.move(width-2,1);
  }
  const folderRow=id=>tree.locator('[data-plan-folder="'+id+'"]');
  await tree.locator('[data-plan-case="'+tc.id+'"]').waitFor();
  const selected=tree.locator('tr[aria-selected=true]');
  for(const id of ['',folder.id,nested]){
    await folderRow(id).locator('.repository-folder-name').click();
    assert.equal(await selected.count(),1);
    assert.equal(await selected.getAttribute('data-plan-folder'),id);
    assert.equal(await tree.locator('.repo-selected').count(),1);
  }
  await folderRow(folder.id).click({modifiers:['Control']});
  assert.equal(await selected.count(),2);
  await folderRow(folder.id).click();
  await folderRow(nested).click({modifiers:['Shift']});
  assert.equal(await selected.count(),2);
  assert.equal(await tree.locator('[data-plan-case].repo-selected').count(),0);
});

test('Repository, Plan, Execution, Import Test Cases and both Scope lists share folder and automation icons',async t=>{
  const {page,base,menu,action,repo,task,project,plan_id}=await fixture(t,'RF-01-001 Service Root','Settings');
  const samples={};
  const icons=tree=>tree.evaluate(table=>['.repository-folder-name svg,.execution-folder-name svg','.automation-tag svg'].map(selector=>{
    const svg=table.querySelector(selector),css=getComputedStyle(svg);
    return [svg.innerHTML,css.stroke,css.fill,css.width,css.height,css.transform];
  }));
  const planName=project.plans.find(plan=>plan.id===plan_id).name;
  async function measure(name,tree){
    const root=tree.locator('.repository-folder-name strong').first();
    assert.equal(await root.textContent(),name==='Repository'?'BMC':planName);
    assert.equal(await root.evaluate(el=>getComputedStyle(el).fontWeight),'600');
    if(name==='Plan')assert.equal(await root.locator('..').getAttribute('title'),planName);
    const code=tree.locator('.plan-list-code').first();
    await code.waitFor();
    samples[name]=await tree.evaluate(table=>{
      const results={};
      const selectors={
        folder:'.repository-folder-name strong,.execution-folder-name strong',count:'.repository-folder-count',
        folderIcon:'.repository-folder-name svg,.execution-folder-name svg',toggle:'button[aria-expanded]',
        automation:'.automation-tag svg',code:'.plan-list-code',caption:'.plan-case-caption'
      };
      for(const [role,selector] of Object.entries(selectors)){
        const el=table.querySelector(selector),s=getComputedStyle(el),r=el.getBoundingClientRect();
        const cell=el.closest('td'),row=el.closest('tr');
        const depth=Number(row.style.getPropertyValue('--depth'));
        const left=role==='count'?el.previousElementSibling.getBoundingClientRect().right:cell.getBoundingClientRect().x+depth*9;
        const geometry=[r.x-left,row.offsetHeight];
        if(['toggle','folderIcon','automation'].includes(role)){
          const svg=el.matches('button')?el.querySelector('svg'):el;
          results[role]=[...geometry,r.width,Number(r.height.toFixed(2)),svg.innerHTML,getComputedStyle(svg).color];
        }else results[role]=[...geometry,...(role==='folder'?[]:[el.textContent]),s.fontFamily,s.fontSize,...(role==='folder'?[]:[s.fontWeight]),s.color];
      }
      return results;
    });
    const row=code.locator('xpath=ancestor::tr[1]'), cellColor=()=>row.locator('td').first().evaluate(el=>getComputedStyle(el).backgroundColor);
    const selected=()=>row.evaluate(el=>el.matches('.repo-selected,[aria-selected=true]')||Boolean(el.querySelector('[name=case]:checked')));
    if(await selected()){
      if(await row.locator('[name=case]').count())await code.click();
      else {
        await code.click();
        await code.click({modifiers:['Control']});
      }
      await page.waitForFunction(el=>!el.matches('.repo-selected,[aria-selected=true]')&&!el.querySelector('[name=case]:checked'),await row.elementHandle(),{timeout:4000});
    }
    await code.hover();
    samples[name].hover=await cellColor();
    await code.click();await page.mouse.move(page.viewportSize().width-2,4);
    await page.waitForFunction(el=>el.matches('.repo-selected,[aria-selected=true]')||Boolean(el.querySelector('[name=case]:checked')),await row.elementHandle());
    samples[name].selected=await cellColor();
    const toggle=tree.locator('button[aria-expanded]').first();
    const cell=toggle.locator('xpath=ancestor::td[1]');
    await cell.click({position:{x:2,y:14}});
    await code.waitFor({state:'hidden'});
    assert.equal(await toggle.getAttribute('aria-expanded'),'false',name+' disclosure gutter');
    await toggle.press('Enter');
    await code.waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true',name+' keyboard disclosure');
  }
  await page.goto('/#/repository');await measure('Repository',page.locator('#repository-table'));
  const repositoryIcons=await icons(page.locator('#repository-table'));
  await page.goto(base+'/plans');await measure('Plan',page.locator('#plan-case-list table'));
  assert.deepEqual(await icons(page.locator('#plan-case-list table')),repositoryIcons);
  await menu('choose-import-source');
  await page.locator('#import-source-list table').waitFor();
  const importTree=page.locator('#import-source-list table');
  async function checkImportTime(){
    const stamp=importTree.locator('.case-source-version').first();
    const metrics=await stamp.evaluate(el=>{
      const line=el.parentElement.getBoundingClientRect();
      const name=el.previousElementSibling.getBoundingClientRect();
      const time=el.firstElementChild.getBoundingClientRect();
      return {right:line.right-time.right,gap:time.left-name.right,
        lines:el.firstElementChild.getClientRects().length,color:getComputedStyle(el).color};
    });
    assert.ok(Math.abs(metrics.right)<1 && metrics.gap>=16);
    assert.equal(metrics.lines,1);
    assert.equal(metrics.color,'rgb(95, 114, 134)');
  }
  await checkImportTime();
  assert.deepEqual(await icons(importTree),repositoryIcons);
  assert.equal(await page.locator('#import-source-list [data-import-root] strong').textContent(),'BMC');
  assert.equal(await page.locator('#import-cases-title + p strong').textContent(),planName);
  const other=await page.request.post('/api/create_plan',{data:{project:'Palette',plan_name:'Other Plan'}});
  assert.ok(other.ok(),await other.text());
  const {plan_id:otherId}=await other.json();
  const copy=await page.request.post('/api/plans/'+otherId+'/repository/testcases',{data:{repository_id:repo.id}});
  assert.ok(copy.ok(),await copy.text());
  await action('close-import-source');
  await page.reload();await menu('choose-import-source');
  await page.locator('#import-workspace-source').selectOption('plan:'+otherId);
  await page.locator('#import-source-list [data-import-root][data-import-id=""]').waitFor();
  const sourceRoot=page.locator('#import-source-list [data-import-root] .repository-folder-name');
  const otherPlan=(await (await page.request.get('/api/projects')).json()).projects.flatMap(p=>p.plans).find(p=>p.id===otherId);
  assert.equal(await sourceRoot.getAttribute('title'),otherPlan.name);
  assert.equal(await sourceRoot.locator('strong').textContent(),otherPlan.name);
  await page.locator('#import-source-list table .plan-list-code').waitFor();
  await checkImportTime();
  assert.deepEqual(await icons(importTree),repositoryIcons);
  await action('close-import-source');
  await page.goto('/#/tasks/list');
  await page.locator('a[href="#/tasks/info/'+task.id+'"]').first().click();
  await page.locator('dialog.task-info-drawer').getByRole('link',{name:'Scope',exact:true}).click();
  assert.equal(await page.locator('.scope-picker .repository-folder-name strong').first().textContent(),planName);
  assert.deepEqual(await icons(page.locator('.scope-tree.scope-picker')),repositoryIcons);
  await page.locator('[data-drawer-close]').click();
  await page.goto('/#/execution');
  const executionTask=page.locator('#execution-task-select');
  await executionTask.waitFor();
  if(await executionTask.inputValue()!==task.id)await executionTask.selectOption(task.id);
  await page.locator('.execution-case-table [data-execution-select]').first().waitFor();
  assert.equal(await page.locator('.execution-case-table .execution-folder-name strong').first().textContent(),planName);
  assert.deepEqual(await icons(page.locator('.execution-case-table')),repositoryIcons);
  await page.getByRole('button',{name:'Settings',exact:true}).click();await action('execution-scope');
  assert.equal(await page.locator('.execution-scope-tree.scope-picker .execution-folder-name strong').first().textContent(),planName);
  assert.deepEqual(await icons(page.locator('.execution-scope-tree.scope-picker')),repositoryIcons);
  for(const [name,sample] of Object.entries(samples))assert.deepEqual(sample,samples.Repository,name);
});

test('Plan creation, editing, folder and Case command palettes',async t=>{
  const {page,base,modal,action,menu,inspect,tc,folder}=await fixture(t);
  await page.goto(base+'/plans');
  for(const name of ['new-plan','edit-plan']){
    await menu(name);await inspect([P,S]);await action('cancel-create-plan');
  }
  await menu('new-plan-folder');await modal.locator('input').fill('New');await inspect([P,S]);await action('repo-close');
  await page.locator('[data-plan-folder="'+folder.id+'"]').click();
  await menu('rename-plan-folder');await modal.locator('input').fill('Renamed');await inspect([P,S]);await action('repo-close');
  await page.locator('[data-plan-case="'+tc.id+'"]').click();
  for(const name of ['edit-case-note','duplicate-case-config']){
    await menu(name);await modal.locator('input').fill('New note');await inspect([P,S]);await action('repo-close');
  }
  await menu('plan-case-parameters');await modal.locator('[type=submit]').waitFor();
  await inspect([P,S]);await action('repo-close');
  await menu('plan-selection-delete');await inspect([D,S]);await modal.locator('[data-delete-reason]').fill('test');await inspect([D,S]);await action('repo-close');
  await menu('plan-history');await inspect([S]);
});

test('Plan and Repository start at 42:58 and keep independent preview widths until reload',async t=>{
  const {page,base}=await fixture(t);
  const plan=base+'/plans',repo='/#/repository';
  const grip=page.getByRole('separator',{name:'Resize details panel'});
  async function checkSplit(panel,percent){
    await page.locator('#'+panel).waitFor();
    const left=await page.locator('.repository-layout>.repository-list').boundingBox();
    const right=await page.locator('#'+panel).boundingBox();
    const divider=await grip.boundingBox();
    assert.equal(await grip.getAttribute('aria-controls'),panel);
    assert.equal(await grip.getAttribute('aria-valuenow'),String(percent));
    assert.equal(divider.width,12);
    assert.ok(Math.abs(left.x+left.width-divider.x)<1);
    assert.ok(Math.abs(divider.x+divider.width-right.x)<1);
    assert.equal(divider.y,right.y);
    assert.equal(divider.height,right.height);
    assert.ok(Math.abs(right.width/(left.width+right.width)-percent/100)<0.001);
  }
  async function dragTo(panel,percent){
    const left=await page.locator('.repository-layout>.repository-list').boundingBox();
    const right=await page.locator('#'+panel).boundingBox();
    const divider=await grip.boundingBox();
    const y=divider.y+80;
    await page.mouse.move(divider.x+2,y);
    await page.mouse.down();
    await page.mouse.move(left.x+(left.width+right.width)*(1-percent/100)+2,y,{steps:6});
    await page.mouse.up();
    await checkSplit(panel,percent);
    assert.equal(await page.locator('body.resizing-repository').count(),0);
  }
  await page.goto(plan);
  await checkSplit('plan-step-preview',58);
  await dragTo('plan-step-preview',48);
  await grip.press('ArrowLeft');
  await checkSplit('plan-step-preview',50);
  await page.goto(repo);
  await checkSplit('repository-preview',58);
  await dragTo('repository-preview',62);
  await grip.press('ArrowRight');
  await checkSplit('repository-preview',60);
  await page.goto(plan);
  await checkSplit('plan-step-preview',50);
  await page.setViewportSize({width:668,height:800});
  await grip.press('End');
  await checkSplit('plan-step-preview',70);
  const trigger=page.locator('#plan-command-bar summary');
  const button=await trigger.boundingBox();
  assert.ok(button.x+button.width<=(await grip.boundingBox()).x);
  await checkToolbarTriangle(trigger,false);
  await trigger.hover();
  await checkToolbarTriangle(trigger,true);
  await trigger.press('Escape');
  await grip.press('Home');
  await checkSplit('plan-step-preview',25);
  await page.goto(repo);
  await checkSplit('repository-preview',60);
  await page.reload();
  await checkSplit('repository-preview',58);
  await page.goto(plan);
  await checkSplit('plan-step-preview',58);
});

test('Repository toolbar groups actions, follows the preview and fits a resized tree',async t=>{
  const {page,repo}=await fixture(t,'RF-01-005 Protocol Version','Palette Plan',[{step_1:'Read the version'}]);
  await page.goto('/#/repository');
  const bar=page.locator('#repository-command-bar'),trigger=bar.locator('summary');
  const preview=page.locator('#repository-preview'),tree=page.locator('#repository-panel .repository-list');
  const row=tree.locator('[data-repository-id="'+repo.id+'"]');
  const search=page.locator('#repository-search'),grip=page.locator('.repository-resizer');
  const cmd=name=>bar.getByRole('button',{name,exact:true});
  await row.click();
  assert.equal(await trigger.innerText(),'Toolbar');
  assert.equal(await page.locator('#workspace').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  assert.equal(await bar.locator('[data-action=view-parameters]').count(),0);
  const parameters=await checkParameters(page,preview.locator('.case-preview-title'));
  for(const width of [1440,1024,668,1920]){
    await page.setViewportSize({width,height:800});
    const before=await preview.boundingBox(),list=await tree.boundingBox();
    assert.ok(Math.abs(list.width/(list.width+before.width)-0.42)<0.001);
    const a=await search.boundingBox(),b=await trigger.boundingBox();
    assert.equal(a.y,b.y);
    assert.equal(a.y,before.y);
    assert.ok(a.x+a.width<b.x&&b.x+b.width<before.x);
    await checkToolbarTriangle(trigger,false);
    await trigger.hover();
    await checkToolbarTriangle(trigger,true);
    const menu=await bar.locator('.plan-commands').boundingBox();
    assert.equal(menu.x,list.x);
    assert.ok(menu.width<=800&&menu.x+menu.width<width);
    assert.deepEqual(before,await preview.boundingBox());
    assert.deepEqual(list,await tree.boundingBox());
    assert.equal(await bar.locator('[title],[data-tooltip]').count(),0);
    assert.deepEqual(await commandsByGroup(bar),[
      ['Organize','New Folder','Rename Folder','Sort','Delete'],
      ['Test Case','Add Test Case','Replace Test Case'],
      ['Version & View','Show Python Code','Show Test Step'],
      ['History','Repository Activity Log','Case History']
    ]);
    await trigger.press('Escape');
    await page.mouse.move(width-2,1);
  }
  await page.setViewportSize({width:668,height:800});
  await grip.press('End');
  assert.equal(await grip.getAttribute('aria-valuenow'),'70');
  const small=await trigger.boundingBox();
  assert.ok(small.x+small.width<=(await grip.boundingBox()).x);
  await checkToolbarTriangle(trigger,false);
  await grip.press('Home');
  assert.equal(await grip.getAttribute('aria-valuenow'),'25');
  await trigger.hover();
  await cmd('Show Python Code').click();
  await preview.locator('pre').waitFor();
  assert.match(await preview.innerText(),/def execute/);
  await trigger.hover();
  await cmd('Show Test Step').press('Enter');
  await preview.getByText('Read the version',{exact:true}).waitFor();
  await search.fill('RF-01-005');
  assert.ok(await page.locator('.plan-tree-search>svg').isHidden());
  await search.press('Tab');
  await cmd('Add Test Case').waitFor();
  assert.ok(await cmd('Add Test Case').isDisabled());
  assert.ok(await cmd('Repository Activity Log').isEnabled());
  await trigger.press('Escape');
  await row.click();
  await trigger.click();
  assert.ok(await cmd('Add Test Case').isEnabled());
  assert.equal(await cmd('Case History').getAttribute('data-id'),repo.id);
  assert.equal(await parameters.getAttribute('data-id'),repo.id);
  await trigger.press('Escape');
  await search.fill('');
  await tree.locator('[data-folder-node]').first().locator('.repository-folder-name').click();
  await trigger.click();
  assert.ok(await cmd('Show Python Code').isDisabled());
  assert.ok(await cmd('Case History').isDisabled());
  assert.ok(await page.locator('#repository-preview [data-action=view-parameters]').isHidden());
});

test('Repository folder, replacement, history and deletion palettes',async t=>{
  const {page,modal,repo,menu,inspect,action}=await fixture(t);
  await page.goto('/#/repository');await menu('repo-folder');
  await modal.locator('input').fill('Folder');await inspect([P,S]);
  await modal.locator('[type=submit]').click();
  await page.locator('tr[data-folder-node]').filter({hasText:/^Folder$/}).first().click();
  await menu('repo-rename');await modal.locator('input').fill('Renamed');await inspect([P,S]);await action('repo-close');
  await page.locator('[data-repository-id="'+repo.id+'"]').click();
  await menu('repo-replace');await inspect([D,S]);
  const replacement={name:'Palette case',modified_at:'2026-12-03T00:00:00+08:00',modify_from:repo.modified_at,change_summary:['Review']};
  await modal.locator('input[type=file]').setInputFiles({name:'palette.py',mimeType:'text/x-python',
    buffer:Buffer.from('TEST_CASE = '+JSON.stringify(replacement)+'\ndef execute(client, context=None): pass\n')});
  await modal.locator('[data-action=repo-confirm]:enabled').waitFor();await inspect([D,S]);
  await checkCommands(page,modal,[S],'[data-toggle-diff]');await action('repo-close');
  await menu('view-parameters');await inspect([S]);await action('repo-close');
  await menu('repo-delete');await inspect([D,S]);await modal.locator('[data-delete-reason]').fill('test');await inspect([D,S]);await action('repo-close');
  await menu('repo-history');await inspect([S]);
});

test('Task Info Scope uses Plan rows and a compact All/Clear control',async t=>{
  const {page,base,plan_id,task}=await fixture(t);
  const name='RF-01-002 '+('Single line case name '.repeat(10)).trim();
  const added=await page.request.post('/api/repository/testcases',{data:{source:
    'TEST_CASE = '+JSON.stringify({name,automation:'manual'})+'\ndef execute(client, context=None): pass\n'}});
  assert.ok(added.ok(),await added.text());
  const imported=await page.request.post('/api/plans/'+plan_id+'/repository/testcases',{data:{repository_id:(await added.json()).id}});
  assert.ok(imported.ok(),await imported.text());
  // Fill the available list height without changing the two selectable cases.
  for(let i=1;i<=24;i++){
    const folder=await page.request.post('/api/plans/'+plan_id+'/folders',{data:{name:'Scope folder '+i}});
    assert.ok(folder.ok(),await folder.text());
  }
  await page.goto(base+'/plans');
  const planTree=page.locator('#plan-case-list table');
  await planTree.locator('[data-plan-case]').first().waitFor();
  const captions=tree=>tree.locator('.plan-case-caption').evaluateAll(rows=>rows.map(row=>row.innerHTML));
  const planCaptions=await captions(planTree);
  const metrics=tree=>tree.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[
    row.querySelector('.plan-case-caption')? 'case':'folder',
    row.getBoundingClientRect().height,getComputedStyle(row.cells[0]).paddingLeft
  ]));
  const planMetrics=await metrics(planTree);
  const rowStyle=tree=>tree.evaluate(table=>['.repository-folder-name strong','.repository-folder-name svg',
    '.repository-folder-count','.automation-tag','.plan-case-caption'].map(selector=>{
    const el=table.querySelector(selector), rect=el.getBoundingClientRect(), css=getComputedStyle(el);
    return [Number(rect.height.toFixed(3)),css.fontWeight,css.fontSize,css.color];
  }));
  const planStyle=await rowStyle(planTree);
  await page.goto('/#/tasks/list');
  const taskEntry=page.locator('a[href="#/tasks/info/'+task.id+'"]').first();
  await taskEntry.waitFor();
  const linkStyle=link=>link.evaluate(async el=>{
    const css=getComputedStyle(el);
    void css.backgroundColor;
    await Promise.all(el.getAnimations().map(animation=>animation.finished));
    return [css.height,css.padding,css.borderRadius,css.fontSize,css.fontWeight,css.color,css.backgroundColor,css.outline];
  });
  const mainNav=page.locator('#navigator .sidebar-navigation');
  const mainLink=mainNav.getByRole('link',{name:'Dashboard',exact:true});
  const mainGeometry=(await linkStyle(mainLink)).slice(0,5);
  await taskEntry.press('Enter');
  const info=page.locator('dialog.task-info-drawer:modal');
  await info.getByRole('link',{name:'Scope',exact:true}).click();
  const tree=info.locator('.scope-tree'), toggle=info.locator('[data-scope-select]'),count=info.locator('.scope-selection-tools [role=status]');
  await toggle.waitFor();
  assert.equal(await tree.locator('thead').count(),0);
  assert.deepEqual(await captions(tree),planCaptions);
  // The Plan previews its first case. Scope has no preview, even for checked cases.
  const scopeStyle=await rowStyle(tree);
  assert.equal(planStyle.at(-1)[1],'600');
  const [height,,size,color]=planStyle.at(-1);
  assert.deepEqual(scopeStyle,[...planStyle.slice(0,-1),[height,'400',size,color]]);
  // Plan may wrap the long name in its split pane. Scope keeps one row per case.
  assert.deepEqual(await metrics(tree),planMetrics.map(([kind,height,indent])=>[kind,28,'6px']));
  assert.equal(await info.locator('.scope-tree-scroll').evaluate(el=>el.scrollWidth>el.clientWidth),true);
  assert.equal(await toggle.innerText(),'All');
  assert.equal(await count.innerText(),'1 selected');
  assert.equal(await toggle.locator('svg').count(),0);
  await checkCommands(page,info,[S],'[data-scope-select]');
  const buttonBox=await toggle.boundingBox(),countBox=await count.boundingBox();
  assert.equal(buttonBox.height,countBox.height);
  assert.equal(buttonBox.y,countBox.y);
  assert.equal(buttonBox.y-(await info.locator('#task-drawer-content').boundingBox()).y,8);
  assert.equal((await info.boundingBox()).width,690);
  const nav=info.getByRole('navigation'), overview=nav.getByRole('link',{name:'Overview'});
  assert.equal(await nav.locator('svg, .sidebar-icon').count(),0);
  await page.mouse.move(0,0);
  const white='rgb(255, 255, 255)', navy='rgb(69, 100, 137)';
  assert.deepEqual((await linkStyle(toggle)).slice(5,7),[navy,white]);
  assert.equal(await nav.evaluate(el=>getComputedStyle(el).backgroundColor),navy);
  const linkInk='rgb(237, 245, 251)', transparent='rgba(0, 0, 0, 0)';
  assert.deepEqual(await linkStyle(overview),[...mainGeometry,linkInk,transparent,'3px none '+linkInk]);
  const current=nav.locator('[aria-current=page]');
  assert.deepEqual(await linkStyle(current),[...mainGeometry,white,'rgb(56, 94, 123)','3px none '+white]);
  for(const link of [overview,current]){
    assert.deepEqual(await link.evaluate(el=>[getComputedStyle(el).borderWidth,getComputedStyle(el).boxShadow]),['0px','none']);
  }
  await overview.hover();
  assert.deepEqual(await linkStyle(overview),[...mainGeometry,linkInk,'rgb(48, 79, 102)','3px none '+linkInk]);
  await page.mouse.move(1000,0);
  await page.keyboard.press('Tab');await overview.focus();
  assert.deepEqual(await linkStyle(overview),[...mainGeometry,linkInk,transparent,'2px solid rgb(172, 216, 255)']);
  async function verifyListScroll(){
    const list=info.locator('.scope-tree-scroll'), position=await toggle.boundingBox();
    await list.hover();
    await page.mouse.wheel(0,400);
    await page.waitForFunction(()=>document.querySelector('.scope-tree-scroll')?.scrollTop>0);
    assert.deepEqual(await toggle.boundingBox(),position);
    assert.equal(await info.locator('#task-drawer-content').evaluate(el=>el.scrollHeight-el.clientHeight),0);
    await list.evaluate(el=>el.scrollTo(0,0));
  }
  await verifyListScroll();
  assert.ok(Math.abs((await info.locator('footer').boundingBox()).height-48.5)<1);
  assert.equal(await info.locator('header').evaluate(el=>getComputedStyle(el).paddingBlock),'6.4px');
  const root=tree.locator('[data-scope-toggle=""]');
  await root.click();
  await toggle.click();
  assert.equal(await toggle.innerText(),'Clear');
  assert.equal(await count.innerText(),'2 selected');
  assert.equal((await toggle.boundingBox()).width,buttonBox.width);
  await root.click();
  await toggle.press('Space');
  assert.equal(await count.innerText(),'0 selected');
  assert.equal(await toggle.innerText(),'All');
  const longRow=tree.locator('tr').filter({hasText:'RF-01-002'});
  await longRow.locator('input').press('Space');
  assert.equal(await count.innerText(),'1 selected');
  page.once('dialog',dialog=>dialog.accept());
  await info.locator('[data-drawer-save]').click();
  await page.waitForFunction(()=>document.querySelector('[data-drawer-save]')?.disabled&&!document.querySelector('[data-drawer-status]')?.textContent);
  const summary=await (await page.request.get('/api/tasks/'+task.id+'/summary')).json();
  assert.deepEqual(summary.testcases.map(c=>c.id),[(await imported.json()).id]);
  await info.locator('[data-drawer-close]').click();
  await page.route('**/api/tasks',async route=>{
    const response=await route.fetch(), data=await response.json();
    data.tasks.find(row=>row.id===task.id).locked=true;
    await route.fulfill({response,json:data});
  });
  await page.evaluate(id=>TaskInfoDrawer.open(id,'scope'),task.id);
  assert.equal(await toggle.isDisabled(),true);
  assert.equal(await info.locator('[name=case]:enabled').count(),0);
  await verifyListScroll();
});

test('Task fields, schedule and drawer command palettes',async t=>{
  const {page,modal,inspect,task}=await fixture(t);
  await page.goto('/#/tasks/list');
  for(const selector of ['[data-task-meta=idesign]','[data-task-meta=fw_package]','[data-task-edit=start_date]','[data-task-edit=actual_start_date]','[data-task-edit=owner]','[data-task-edit=task_status]']){
    await page.locator(selector).first().press('Enter');
    if(selector.includes('fw_package')){
      await checkCommands(page,modal,[S],'[data-fw-add]');
      await modal.getByRole('button',{name:'Add FW Item',exact:true}).click();
      await checkCommands(page,modal,[D],'.fw-package-row:last-child [data-fw-remove]');
    }
    await inspect([P,S]);await page.keyboard.press('Escape');
  }
  await page.goto('/#/tasks');
  await page.locator('[data-schedule-action=day]').first().click();await inspect([P,S]);await page.keyboard.press('Escape');
  await page.locator('[data-schedule-action=task]').first().click();await inspect([P,S]);await page.keyboard.press('Escape');
  await page.evaluate(id=>TaskInfoDrawer.open(id,'connection'),task.id);
  await checkCommands(page,modal,[D],'.connection-lan-row:first-child [data-remove-port]');
  await checkCommands(page,modal,[S],'[data-add-port]');await modal.locator('[name=lan_ip]').first().fill('192.0.2.1');await inspect([P,D,S]);
  await modal.locator('[data-drawer-close]').click();await inspect([S,P,D]);
  assert.deepEqual(await modal.locator('.dialog-commands button').allTextContents(),['Back','Save','Discard']);
  const [backBox,saveBox]=await Promise.all(['stay','save'].map(value=>modal.locator('[value='+value+']').boundingBox()));
  assert.equal(backBox.y,saveBox.y);
  assert.ok(saveBox.x-backBox.x-backBox.width>8);
  await modal.locator('[value=discard]').click();
  await page.locator('dialog.task-info-drawer').waitFor({state:'detached'});
  await page.route('**/connection-hints',route=>route.fulfill({status:503,json:{error:'Temporary test failure'}}));
  await page.evaluate(id=>TaskInfoDrawer.open(id,'connection'),task.id);
  await checkCommands(page,modal,[S],'[data-drawer-retry]');await modal.locator('[data-drawer-close]').click();
  await page.locator('dialog.task-info-drawer').waitFor({state:'detached'});
  await page.unroute('**/connection-hints');
  await page.goto('/#/tasks/list');
  await page.locator('a[href="#/tasks/info/'+task.id+'"]').first().click();
  const info=page.locator('dialog.task-info-drawer:modal');
  await info.locator('[data-drawer-content][aria-busy=false]').waitFor();
  const nav=info.getByRole('navigation',{name:'Task Info'});
  assert.equal(await nav.getByRole('link',{name:'Overview'}).getAttribute('aria-current'),'page');
  const box=await info.boundingBox(), viewport=page.viewportSize();
  assert.ok(Math.abs(box.x+box.width/2-viewport.width/2)<2 && Math.abs(box.y+box.height/2-viewport.height/2)<2);
  assert.ok((await nav.boundingBox()).x < (await info.locator('#task-drawer-content').boundingBox()).x);
  assert.equal(await info.locator('[data-drawer-status]').isVisible(),false);
  for(const name of ['Plan Start Date','Status']){
    await info.getByRole('textbox',{name,exact:true}).press('Enter');
    await page.locator('#task-cell-dialog:modal').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#task-cell-dialog').waitFor({state:'hidden'});
  }
  async function checkItemRows(rows,addButton,removeName){
    const boxes=await rows.evaluateAll(nodes=>nodes.map(node=>{
      const {y,height}=node.getBoundingClientRect();
      return {y,height};
    }));
    const addBox=await addButton.boundingBox();
    for(const [index,row] of boxes.entries()){
      assert.equal(row.height,addBox.height);
      assert.equal((boxes[index+1]||addBox).y-row.y-row.height,7.5);
      const remove=rows.nth(index).getByRole('button',{name:removeName,exact:true});
      assert.equal((await remove.innerText()).trim(),'×');
      const box=await remove.boundingBox();
      assert.deepEqual([box.width,box.height,box.y-row.y],[24,24,(row.height-24)/2]);
    }
    assert.equal(addBox.height,30);
  }
  const fwAdd=info.getByRole('button',{name:'Add FW Item',exact:true}), fwRows=info.locator('.fw-package-row');
  const fwAddBox=await fwAdd.boundingBox(), fwCount=await fwRows.count();
  await fwAdd.click();
  assert.equal(await fwRows.count(),fwCount+1);
  const rightColumn=await info.getByRole('textbox',{name:'Plan Start Date',exact:true}).boundingBox();
  for(const row of await fwRows.all()){
    const version=await row.locator('[data-fw-version]').boundingBox();
    const remove=await row.locator('[data-fw-remove]').boundingBox();
    assert.equal(version.x,rightColumn.x);
    assert.equal(remove.x+remove.width,rightColumn.x+rightColumn.width);
    assert.equal(remove.x-version.x-version.width,12);
  }
  await checkCommands(page,fwRows.last(),[D],'[data-fw-remove]');
  await checkItemRows(fwRows,fwAdd,'Remove FW Item');
  await fwRows.last().getByRole('button',{name:'Remove FW Item',exact:true}).press('Enter');
  assert.equal(await fwRows.count(),fwCount);
  await nav.getByRole('link',{name:'Connection'}).click();
  const portRow=info.locator('.connection-lan-row').first();
  const removePort=portRow.getByRole('button',{name:'Remove LAN Port'});
  await removePort.waitFor();
  const addPort=info.getByRole('button',{name:'Add LAN Port',exact:true});
  const addPortBox=await addPort.boundingBox();
  const fieldsBox=await info.locator('.connection-group .fields').first().boundingBox();
  assert.equal(addPortBox.x,fieldsBox.x);
  assert.equal(addPortBox.width,fieldsBox.width);
  assert.deepEqual([addPortBox.x,addPortBox.width,addPortBox.height],[fwAddBox.x,fwAddBox.width,fwAddBox.height]);
  await checkCommands(page,portRow,[D],'[data-remove-port]');
  const userBox=await info.locator('[name=username]').boundingBox();
  const passwordBox=await info.locator('[name=password]').boundingBox();
  const ipBox=await portRow.locator('[name=lan_ip]').boundingBox();
  const removeBox=await removePort.boundingBox();
  assert.equal(removeBox.width,24);
  assert.equal(removeBox.height,24);
  assert.equal((await portRow.boundingBox()).height,ipBox.height);
  assert.equal(ipBox.y-passwordBox.y-passwordBox.height,passwordBox.y-userBox.y-userBox.height);
  const ports=info.locator('.connection-lan-row'), initialPortCount=await ports.count();
  await addPort.click({position:{x:addPortBox.width-12,y:addPortBox.height/2}});
  assert.equal(await ports.count(),initialPortCount+1);
  await checkItemRows(ports,addPort,'Remove LAN Port');
  const prompts=[];
  const capturePrompt=dialog=>{prompts.push(dialog.type());return dialog.dismiss();};
  page.on('dialog',capturePrompt);
  await ports.last().getByRole('button',{name:'Remove LAN Port'}).click();
  page.off('dialog',capturePrompt);
  assert.deepEqual(prompts,[]);
  assert.equal(await ports.count(),initialPortCount);
  await nav.getByRole('link',{name:'Note',exact:true}).click();
  await info.locator('textarea[name=notes]').fill('Draft');
  assert.equal(await info.locator('[data-drawer-status]').innerText(),'Unsaved changes');
  await page.keyboard.press('Escape');
  await page.locator('dialog.task-drawer-confirm [value=stay]').click();
  assert.equal(await info.locator('textarea[name=notes]').inputValue(),'Draft');
  await inspect([P,D,S],info);
  await info.locator('[data-drawer-close]').click();
  await page.locator('dialog.task-drawer-confirm [value=discard]').click();
  await info.waitFor({state:'detached'});
  await page.evaluate(()=>TaskInfoDrawer.open(null));await inspect([P,D,S],info);
  await info.locator('#manager-type').selectOption('Plan');
  await info.locator('#manager-project').selectOption({label:'Palette'});
  await info.locator('[data-drawer-save]:enabled').waitFor();
  await inspect([P,D,S],info);
});

test('Execution, reports, floating viewer and parameter editor palettes',async t=>{
  const {page,base,modal,project,plan_id,repo,tc,task,action,inspect}=await fixture(t);
  await page.goto('/#/execution');
  await page.locator('#execution-task-select').selectOption(task.id);
  await page.locator('[data-execution-case]').first().focus();
  const header=page.locator('.execution-log-pane header');
  const parameters=await checkParameters(page,header);
  const upper=await parameters.boundingBox(),lower=await header.locator('[data-execution-export]').boundingBox();
  assert.ok(upper.y+upper.height<=lower.y);
  assert.equal(upper.x,lower.x);
  assert.equal(upper.width,lower.width);
  for(const [name,roles] of [['execution-parameters',[P,S]],['execution-scope',[P,S]],['execution-report-preview',[S,S]]]){
    if(name!=='execution-parameters')await page.getByRole('button',{name:'Settings',exact:true}).click();
    await action(name);
    await modal.locator('button').last().waitFor();
    if(name==='execution-parameters')await modal.locator('button[type=submit]').waitFor();
    await inspect(roles);await page.keyboard.press('Escape');
  }
  await action('execution-annotation');await inspect([P,S]);await page.keyboard.press('Escape');
  await page.goto(base+'/reports');await action('report-select');
  await page.locator('[data-report-select=plan]').check();await action('report-generate');await inspect([P,S]);
  await checkCommands(page,modal,[S],'[data-report-move=area]');
  const reference=modal.getByRole('button',{name:'Reference',exact:true});
  const width=(await reference.boundingBox()).width;
  await reference.click();
  const report=modal.locator('#reference-area').getByRole('button',{name:'Report',exact:true});
  assert.equal((await report.boundingBox()).width,width);
  await report.click();
  await modal.locator('#report-area').getByRole('button',{name:'Reference',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await page.goto(base+'/plans');await page.locator('[data-plan-case]').first().waitFor();
  for(const [type,ref,roles] of [
    ['viewer',{kind:'repository',caseId:repo.id},[S]],
    ['parameters',{kind:'repository',caseId:repo.id},[S]],
    ['parameters',{kind:'plan',planId:plan_id,caseId:tc.id},[P,S]]
  ]){
    await page.evaluate(([type,ref])=>CaseWindows.open(type,ref),[type,{...ref,name:'Palette case',contextLabel:project.name}]);
    const win=page.locator('[data-case-window="'+type+'"]');
    await inspect(roles,win);await win.locator('[data-window-close]').click();
  }
});

test('Plan source import, conflict choices, static dialogs and Repository import results',async t=>{
  const {page,modal,base,repo,tc,action,menu,inspect}=await fixture(t);
  const versioned = newVersion => 'TEST_CASE = '+JSON.stringify({name:'Palette case',modified_at:newVersion,modify_from:'2026-12-01T00:00:00+08:00',change_summary:['Update']})+'\ndef execute(client, context=None): pass\n';
  const next=versioned('2026-12-02T00:00:00+08:00');
  const res=await page.request.put('/api/repository/testcases/'+repo.id,{data:{previous_modified_at:repo.modified_at,source:next}});
  assert.ok(res.ok(),await res.text());
  await page.goto(base+'/plans');await menu('plan-case-versions');
  const header=modal.locator('.plan-version-table thead tr');
  const bounds=await header.boundingBox();
  const checkbox=await header.locator('input[type=checkbox]').boundingBox();
  assert.ok(Math.abs(bounds.height-40*2/3)<1,'Single-line version header height');
  assert.ok(checkbox.y>=bounds.y && checkbox.y+checkbox.height<=bounds.y+bounds.height);
  for(const heading of await modal.locator('.plan-version-table thead th').all()){
    assert.deepEqual(await heading.evaluate(el=>{
      const style=getComputedStyle(el);
      return [style.backgroundColor,style.color];
    }),['rgb(233, 236, 241)','rgb(32, 52, 72)']);
  }
  await modal.locator('[data-version-select-all]').check();await inspect([P,S]);
  assert.equal(await modal.locator('[data-version-preview]').innerText(),'Preview');
  await modal.locator('[data-version-preview]').click();await modal.locator('[data-version-confirm]').waitFor();
  await inspect([S,D,S]);
  assert.equal(await modal.locator('[data-version-confirm]').innerText(),'Replacen · 1 Case');
  const diff=modal.locator('[data-toggle-diff]').first();
  assert.equal(await diff.innerText(),'Show Diff');
  assert.deepEqual(await diff.evaluate(el=>[getComputedStyle(el).borderRadius,el.offsetHeight]),['999px',36]);
  await checkCommands(page,modal,[S],'[data-toggle-diff]');
  await modal.locator('[data-toggle-diff]').click();
  assert.equal(await diff.innerText(),'Hide Diff');
  await checkCommands(page,modal,[S],'[data-toggle-diff]');await action('repo-close');
  await action('update-plan-case');await inspect([D,S]);assert.equal(await modal.locator('[data-action=repo-confirm]').innerText(),'Replace');await action('repo-close');
  await menu('choose-import-source');const importer=page.locator('#plan-import-workspace-dialog');
  await importer.locator('#import-workspace-source').waitFor();await inspect([P,S],importer);
  await importer.locator('[data-import-kind=case] input').first().check();
  await inspect([P,S],importer);
  await importer.locator('#plan-import-submit').click();
  const conflict=page.locator('#import-conflict-dialog');await inspect([P,D,S,S],conflict);await action('cancel-import-conflicts');
  await action('close-import-source');
  for(const [id,roles] of [['confirm-dialog',[D,S]],['plan-import-dialog',[P,S]]]){
    const win=page.locator('#'+id);await win.evaluate(el=>el.showModal());await inspect(roles,win);await page.keyboard.press('Escape');
  }
  await page.goto('/#/repository');
  await page.locator('[data-repository-id="'+repo.id+'"]').click();await menu('view-standard-history');await inspect([S]);
  await checkCommands(page,modal,[S],'[data-toggle-diff]');await action('repo-close');
  await page.locator('#repository-file-picker').setInputFiles({
    name:'palette.py',mimeType:'text/x-python',buffer:Buffer.from(next.replace('Palette case','Imported palette case'))
  });
  const result=page.locator('#repository-import-results');
  await result.locator('[data-import-close]:enabled').waitFor();await inspect([S],result);
});

test('name-only updates, same-version conflict and page style isolation',async t=>{
  const {page,base,modal,tc,menu,action,inspect}=await fixture(t);
  const changed=await page.request.patch('/api/testcases/'+tc.id,{data:{display_name:'Earlier title'}});
  assert.ok(changed.ok(),await changed.text());
  await page.goto(base+'/plans');await menu('plan-case-versions');
  await modal.locator('[data-version-select-all]').check();await modal.locator('[data-version-preview]').click();
  await modal.locator('[data-version-confirm]').waitFor();await inspect([S,P,S]);
  assert.equal(await modal.locator('[data-version-confirm]').innerText(),'Update · 1 Case');await action('repo-close');
  const pill=page.locator('#plan-case-list .plan-version-update');
  assert.ok(await pill.evaluate(el=>{
    const style=getComputedStyle(el);
    return style.borderWidth==='0px'&&parseFloat(style.borderRadius)>=el.offsetHeight/2;
  }));
  await action('update-plan-case');await inspect([P,S]);assert.equal(await modal.locator('[data-action=repo-confirm]').innerText(),'Update');await action('repo-close');
  await menu('choose-import-source');
  const workspace=page.locator('#plan-import-workspace-dialog');
  await workspace.locator('[data-import-kind=case] input').first().check();
  await workspace.locator('#plan-import-submit').click();
  await inspect([D,S,S],page.locator('#import-conflict-dialog'));await action('cancel-import-conflicts');
  await action('close-import-source');
  for(const [route,selector] of [[base+'/plans','#plan-command-bar summary'],['/#/repository','.repository-tools summary'],['/#/dashboard','[data-action=new-project]']]){
    await page.goto(route);
    const btn=page.locator(selector).first();await btn.waitFor();
    const sheet=page.locator('link[href="/dialog_buttons.css"]');
    async function snapshot(){
      const entries=[];
      for(const over of [false,true]){
        if(over)await btn.hover();else await page.mouse.move(page.viewportSize().width-1,0);
        entries.push(await btn.evaluate(async el=>{
          const s=getComputedStyle(el);
          void s.backgroundColor;
          await Promise.all(el.getAnimations().map(animation=>animation.finished));
          return [s.backgroundColor,s.color,s.borderColor,s.boxShadow,s.borderRadius];
        }));
      }
      return entries;
    }
    const active=await snapshot();
    await sheet.evaluate(el=>{el.disabled=true;});
    assert.deepEqual(await snapshot(),active,route);
    await sheet.evaluate(el=>{el.disabled=false;});
  }
});
