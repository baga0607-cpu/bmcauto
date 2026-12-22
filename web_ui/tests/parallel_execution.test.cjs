const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage,saveProjectSkus}=require('./isolated_browser_page.cjs');

test('Parallel execution survives a reload and routes requests, stop and recovery to the selected Task',async t=>{
 const page=await isolatedBrowserPage(t,{redfishFixture:[
   'class Client:',
   '    def login(self,**kw): pass',
   '    def logout(self): pass',
   '    def get(self,uri): return type("Reply",(),dict(status=200,dict={}))()',
   'def redfish_client(**kw):',
   '    if kw.get("username")=="expired": raise RuntimeError("Expired")',
   '    return Client()'
 ].join('\n')});
 page.setDefaultTimeout(11000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const post=async(url,data)=>{
   const response=await page.request.post(url,{data});
   assert.ok(response.ok(),await response.text());
   return response.json();
 };
 await post('/api/create_project',{project:'Parallel'});
 await saveProjectSkus(page,'Parallel');
 const {plan_id}=await post('/api/create_plan',{project:'Parallel',sku_id:'a',plan_name:'Plan'});
 const source="TEST_CASE={'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name':'RF-01-001 Operator input','automation':'semi_automatic'}\n"+
  "def run(ctx):\n    ctx.client.get('/redfish/v1/')\n    assert input('Continue?')=='yes'\n    with ctx.step(1) as step:\n        step.checkpoint('probe','PASS',actual='yes')\n";
 const repo=await post('/api/repository/testcases',{source});
 const tc=await post('/api/plans/'+plan_id+'/repository/testcases',{repository_id:repo.id});
 const tasks=[];
 for(const host of ['a.invalid','b.invalid']){
   const task=await post('/api/tasks',{plan_id,sku_id:'a',name:host,setup:{start_date:'2026-12-21',end_date:'2026-12-21'}});
   tasks.push(task);
   await post('/api/tasks/'+task.id+'/testcases/import',{testcases:[tc.id]});
   await post('/api/tasks/'+task.id+'/settings',{host:'https://'+host});
 }
 const [a,b]=tasks;
 const row=task=>page.locator('[data-monitor-task="'+task.id+'"]');
 const go=async task=>{
   await page.locator('#execution-task-select').selectOption(task.id);
   await page.locator('#execution-panel[data-execution-task-id="'+task.id+'"]').waitFor();
 };
 const run=async task=>{
   await go(task);
   const box=page.locator('[data-execution-case] input').first();
   if(!await box.isChecked())await box.check();
   await page.locator('[data-action=run]:enabled').click();
   await row(task).getByText('Waiting',{exact:true}).waitFor();
 };
 await page.goto('/#/execution');
 await run(a);
 await run(b);
 await page.reload();
 await page.locator('.execution-badge').getByText('2',{exact:true}).waitFor();
 await row(a).locator('.waiting').click();
 await page.locator('#execution-panel[data-execution-task-id="'+a.id+'"]').waitFor();
 await page.locator('#run-input').fill('yes');
 await page.getByRole('button',{name:'Submit response'}).click();
 await row(a).getByText('Complete',{exact:true}).waitFor().catch(async error=>{
   console.log(await page.locator('body').innerText(), errors);
   throw error;
 });
 await row(b).locator('.waiting').click();
 await page.locator('#execution-panel[data-execution-task-id="'+b.id+'"]').waitFor();
 await page.locator('[data-action=stop]').click();
 assert.match(await page.locator('dialog[open]').innerText(),new RegExp(b.name));
 await page.locator('[data-stop-confirm]').click();
 await row(b).locator('.monitor-state.stop').waitFor();
 await post('/api/tasks/'+b.id+'/settings',{host:'https://b.invalid',username:'expired'});
 const check=page.locator('[data-execution-case] input').first();
 if(!await check.isChecked())await check.check();
 await page.locator('[data-action=run]:enabled').click();
 await row(b).locator('.monitor-state.interrupted').waitFor();
 await page.locator('[data-action=resume-batch]').click();
 assert.match(await page.locator('dialog[open]').innerText(),/authentication/);
 await page.locator('[name=recovery][value=restart]').check();
 await page.locator('[data-recover]').click();
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.locator('[name=recovery][value=skip]').check();
 await page.locator('[data-recover]').click();
 await row(b).getByText('Complete',{exact:true}).waitFor().catch(async error=>{
   console.log(await page.locator('body').innerText(),errors);
   throw error;
 });
 assert.equal(await row(b).locator('.monitor-count.block b').innerText(),'1');
 assert.deepEqual(errors,[]);
});
