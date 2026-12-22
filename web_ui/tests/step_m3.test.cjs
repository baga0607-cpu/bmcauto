const test=require('node:test');
const assert=require('node:assert/strict');
const {isolatedBrowserPage,saveProjectSkus}=require('./isolated_browser_page.cjs');

test('Held resources require physical verification and a separate, cancellable confirmation',async t=>{
 const page=await isolatedBrowserPage(t);
 page.setDefaultTimeout(9000);
 const post=async(url,data)=>{
   const response=await page.request.post(url,{data});
   assert.ok(response.ok(),await response.text());
   return response.json();
 };
 await post('/api/create_project',{project:'Safety'});
 await saveProjectSkus(page,'Safety');
 const {plan_id}=await post('/api/create_plan',{project:'Safety',sku_id:'a',plan_name:'Test'});
 const task=await post('/api/tasks',{plan_id,sku_id:'a',name:'Held fixture',setup:{start_date:'2026-12-21',end_date:'2026-12-21'}});
 const url='/api/tasks/'+task.id;
 const payloads=[];
 await page.route('**'+url+'/summary',async route=>{
   const response=await route.fetch();
   await route.fulfill({json:{...await response.json(),safety_state:'Held'}});
 });
 await page.route('**'+url+'/execution/safety',route=>{
   if(route.request().method()==='GET')return route.fulfill({json:{
     run_id:'run-1',resources:[['host','device.invalid']],state:'Held',actions:['release'],
     cleanup:[{key:'<restore>',state:'Waived'}],audit:[],progress:{}
   }});
   const payload=route.request().postDataJSON();
   payloads.push(payload);
   return route.fulfill({json:payload.confirmation?{status:'Released'}:
     {confirmation:'confirm-'+payloads.length,actor:'operator',details:{reason:payload.reason}}});
 });
 await page.goto('/#/execution');
 await page.locator('#execution-task-select').selectOption(task.id);
 await page.getByRole('button',{name:'Review lock'}).click();
 const dialog=page.getByRole('dialog',{name:'Execution safety'});
 assert.match(await dialog.innerText(),/<restore> · Waived/);
 await dialog.locator('select[name=action]').selectOption('release');
 await dialog.locator('[name=reason]').fill('Replacement installed');
 await dialog.locator('[name=evidence]').fill('Ticket 5');
 await dialog.locator('[name=disposition]').selectOption('replaced');
 await dialog.getByText('Submit',{exact:true}).click();
 assert.equal(payloads.length,0);
 await dialog.locator('[name=workers_stopped]').check();
 await dialog.locator('[name=connections_closed]').check();
 const confirm=page.getByRole('dialog',{name:'Confirm Release retained lock'});
 for(const choice of ['Cancel','Confirm']){
   await dialog.getByText('Submit',{exact:true}).click();
   await confirm.getByRole('button',{name:choice,exact:true}).click();
   if(choice==='Cancel')assert.equal(payloads.length,1);
 }
 await dialog.waitFor({state:'hidden'});
 assert.equal(payloads.length,3);
 assert.equal(payloads[1].workers_stopped,true);
 assert.equal(payloads[1].connections_closed,true);
 assert.equal(payloads[1].run_id,'run-1');
 assert.deepEqual(payloads[2],{...payloads[1],confirmation:'confirm-2'});
 const result=await page.evaluate(()=>PlanMatrix.summarize({testcases:[{id:1}],tasks:[{testcases:[{id:1,status:'Error'}]}]}));
 assert.equal(result.counts.Error,1);
 assert.equal(result.completed,1);
});
