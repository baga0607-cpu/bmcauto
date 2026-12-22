const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 const specs={text:{type:'string',label:'Text',default:''},count:{type:'integer',label:'Count',default:0},enabled:{type:'boolean',label:'Enabled',default:false}};
 const cases=[{id:'a',tc_name:'Case A',automation:'semi_automatic',parameter_count:3,parameters_complete:false},{id:'b',tc_name:'Case B',automation:'automatic',parameter_count:1,parameters_complete:true},{id:'c',tc_name:'Case C',automation:'manual',parameter_count:0,parameters_complete:true},{id:'locked',tc_name:'Locked Case',automation:'semi_automatic',parameter_count:1,parameters_complete:true}].map(c=>({...c,script_kind:'single',folder_id:null}));
 const definitions={a:{id:'a',tc_name:'Case A',source:'TEST_CASE = {"name": "Case A"}\n# source A <safe>\n',metadata:{parameters:specs},settings:{text:'',count:0,enabled:false},settings_revision:0},b:{id:'b',tc_name:'Case B',source:'# source B\n',metadata:{parameters:{text:specs.text}},settings:{text:'B value'},settings_revision:0},c:{id:'c',tc_name:'Case C',source:'# source C\n',metadata:{parameters:{}},settings:{},settings_revision:0},locked:{id:'locked',tc_name:'Locked Case',source:'# locked\n',metadata:{parameters:{text:specs.text}},settings:{text:'locked'},settings_revision:0,editing_locked:true}};
 const project={id:'p',name:'Project',plans:[{id:'plan',name:'Plan',folders:[],testcases:cases,tasks:[]}]};let holdA;
 await page.route('http://windows.test/**',async route=>{
  const u=new URL(route.request().url());let data;
  if(u.pathname==='/api/projects')data={projects:[project]};
  else if(/\/definition$/.test(u.pathname)){
   const id=u.pathname.split('/')[5];if(id==='a'&&holdA&&route.request().method()==='GET')await holdA;
   if(route.request().method()==='PUT'){const body=route.request().postDataJSON();writes.push({id,body});assert.equal(body.source,definitions[id].source);assert.equal(body.settings_revision,definitions[id].settings_revision);definitions[id]={...definitions[id],settings:body.settings,settings_revision:body.settings_revision+1};cases.find(c=>c.id===id).parameters_complete=Object.values(body.settings).every(v=>typeof v!=='string'||v.trim().length>0);}
   data=definitions[id];
  }else if(u.pathname==='/api/repository/case-histories')data=[];
 else if(u.pathname==='/api/repository/testcases')data=[{id:'repo',name:'Repo Case',folder_id:'root',metadata:{automation:'manual',parameters:{text:specs.text}}}];
  else if(u.pathname==='/api/repository/folders')data=[{id:'root',name:'BMC',parent_id:null,is_root:true,position:0}];
  else if(u.pathname==='/api/repository/testcases/repo')data={id:'repo',name:'Repo Case',source:'# repository source',metadata:{parameters:{text:specs.text}}};
  else if(u.pathname.startsWith('/api/'))throw Error('Unexpected API '+u.pathname);
  else return route.fulfill({body:fs.readFileSync(path.join(__dirname,'../static',u.pathname==='/'?'index.html':u.pathname.slice(1))),contentType:u.pathname.endsWith('.js')?'application/javascript':u.pathname.endsWith('.css')?'text/css':'text/html'});
  await route.fulfill({json:data});
 });
 await page.goto('http://windows.test/#/project/p/plans');await page.locator('[data-plan-case=a]').waitFor();
 const row=id=>page.locator('[data-plan-case="'+id+'"]');
 const preview=page.locator('#plan-step-preview');
 const code=preview.locator('pre');
 const parameters=preview.locator('[data-action=plan-case-parameters]');
 const editor=page.locator('dialog[open].plan-parameters-dialog');
 const field=editor.locator('[name="p:text"]');
 const save=editor.locator('[type=submit]');
 async function select(id){
  await row(id).click();
  await page.locator('#plan-step-preview[data-case-id="'+id+'"]').waitFor();
 }
 for(const height of [1000,850]){
  await page.setViewportSize({width:1440,height});
  await page.waitForFunction(()=>{
   const [header,toolbar,list,panel]=['.plan-workspace-head','#plan-command-bar','#plan-case-list','#plan-step-preview']
    .map(selector=>document.querySelector(selector).getBoundingClientRect());
   return header.bottom<=toolbar.top && toolbar.bottom<=list.top+1 && list.right<=panel.left+1 &&
    list.height>0 && list.bottom<=innerHeight+1 && panel.bottom<=innerHeight+1;
  });
 }
 await select('a');
 await preview.locator('[data-preview-mode=code]').click();
 await code.waitFor();
 assert.equal(await code.textContent(),definitions.a.source);
 assert.equal(await code.locator('safe').count(),0);
 assert.equal(page.context().pages().length,1);
 for(const value of ['   ','Filled A']){
  await parameters.click();
  await field.fill(value);
  await save.click();
  await editor.waitFor({state:'hidden'});
  assert.deepEqual(writes.at(-1).body.settings,{text:value,count:0,enabled:false});
  await page.locator('[data-action=plan-case-parameters][data-id=a]').waitFor();
 }
 assert.deepEqual(writes.map(w=>[w.id,w.body.settings_revision]),[['a',0],['a',1]]);
 await parameters.click();
 await field.waitFor();
 assert.equal(await field.inputValue(),'Filled A');
 await field.fill('unsaved');
 page.once('dialog',d=>d.dismiss());
 await page.keyboard.press('Escape');
 assert.equal(await field.inputValue(),'unsaved');
 page.once('dialog',d=>d.accept());
 await page.keyboard.press('Escape');
 await editor.waitFor({state:'hidden'});
 await select('b');
 await parameters.click();
 await field.waitFor();
 assert.equal(await field.inputValue(),'B value');
 await page.keyboard.press('Escape');
 // Release A only after B has rendered to exercise the stale response guard.
 let releaseA;
 holdA=new Promise(resolve=>{releaseA=resolve;});
 await preview.locator('[data-preview-mode=code]').click();
 const pending=page.waitForResponse(r=>r.url().endsWith('/a/definition'));
 await select('a');
 await select('b');
 await code.waitFor();
 releaseA();
 await pending;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal(await code.textContent(),definitions.b.source);
 await select('c');
 assert.ok(await parameters.isHidden());
 await select('locked');
 await parameters.click();
 await field.waitFor();
 assert.ok(await field.isDisabled());
 assert.ok(await save.isDisabled());
 assert.match(await editor.innerText(),/read-only/);
 await page.keyboard.press('Escape');
 await page.goto('http://windows.test/#/repository');
 await page.locator('[data-repository-id=repo]').click();
 await page.locator('.repository-tools summary').click();
 await page.locator('[data-action=repo-show-preview][data-preview-mode=code]').click();
 await page.locator('#repository-preview pre').waitFor();
 assert.equal(await page.locator('#repository-preview pre').textContent(),'# repository source');
 assert.equal(await preview.count(),0);
 assert.equal(writes.length,2);
 assert.deepEqual(errors,[]);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
