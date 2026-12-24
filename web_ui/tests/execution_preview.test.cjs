const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.BMC_PLAYWRIGHT_MODULE||'playwright');

async function fixture(t){
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(6500);
  const errors=[],reads=[];
  page.on('pageerror',e=>errors.push(e.message));
  const tc={id:'a',tc_name:'Read service',status:'Running',selected:true,automation:'automatic',script_kind:'single'};
  const other={...tc,id:'b',tc_name:'Unchanged member',status:'Passed',selected:false};
  const task={id:'t',name:'Test preview',task_type:'Test',plan_id:'plan',project_id:'p',setup:{},
    testcases:[tc,other],execution_active:true,execution_phase:'Running',current_case_id:'a'};
  const projects=[{id:'p',name:'Test project',plans:[{id:'plan',name:'Test Plan',tasks:[task],testcases:task.testcases,folders:[]}]}];
  const data={version:1,view:'preview',id:'a',task_id:'t',run_id:'first',has_log:true,
    steps:[{step:1,action:'Initial operation',status:'Running',checkpoints:[]}]};
  const peer={...data,phase:'Saved',id:'b',run_id:'peer',steps:[{step:1,action:'Saved peer',status:'Completed',checkpoints:[]}]};
  let gate;
  await page.route('http://steps.test/**',async route=>{
    const u=new URL(route.request().url()),url=u.pathname;
    if(!url.startsWith('/api/'))return route.fulfill({path:path.resolve(__dirname,'../static',url==='/'?'index.html':url.slice(1))});
    if(url.endsWith('/logs')){
      const snapshot=url.includes('/b/')?peer:{...data,phase:task.execution_phase||data.phase||'Saved'};
      reads.push(u.search);
      if(u.searchParams.get('structured')==='1'){
        const run=u.searchParams.get('if_run');
        assert.equal(run,snapshot.run_id);
        const full={...snapshot,view:'full',steps:[{step:1,checkpoints:[
          {key:'x',label:'A',observations:[{judgement:'FAIL',observation_id:'obsA',actual:'other failure'}]},
          {key:'y',label:'B',observations:[
            {judgement:'PASS',observation_id:'pass',actual:'unrelated'},
            {judgement:'FAIL',observation_id:'obsB',actual:false,reason:'Wrong type'},
            {judgement:'FAIL',observation_id:'obsC',actual:0,reason:'Zero value'}]}]}]};
        if(gate)await gate;
        return route.fulfill({json:full});
      }
      assert.equal(u.search,'?structured=preview');
      return route.fulfill({json:snapshot});
    }
    return route.fulfill({json:url.endsWith('/summary')?task:url==='/api/tasks'?{tasks:[task]}:{projects}});
  });
  await page.clock.install();
  await page.goto('http://steps.test/#/execution');
  await page.locator('[data-step-list]').getByText('Initial operation').waitFor();
  const refresh=async()=>{
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/t/summary')),
      page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))),page.clock.runFor(2100)]);
    await page.waitForTimeout(70);
  };
  return {page,tc,task,data,reads,errors,refresh,hold:()=>new Promise(resolve=>{
    gate=new Promise(release=>resolve(release));
  })};
}

test('active phase, recovery, Cleanup, manual override and partial rerun stay scoped to the Case',async t=>{
  const {page,tc,task,data,refresh,errors}=await fixture(t);
  const verdict=page.locator('[data-execution-verdict]');
  const panel=page.locator('[data-step-list]');
  for(const phase of ['Waiting','Interrupted','Running','Cleanup','Held','Stopping']){
    task.execution_phase=phase==='Held'?'Interrupted':phase==='Stopping'?'Running':phase;
    task.safety_state=phase==='Held'?'Held':null;
    task.stop_requested=phase==='Stopping';
    if(phase==='Running'){
      data.run_id='restarted';
      data.steps[0].action='Recovered operation';
    }
    await refresh();
    await verdict.getByText(phase,{exact:true}).waitFor();
    assert.equal(await verdict.getAttribute('data-bmc-verdict'),null);
    if(phase==='Held')assert.match(await page.locator('[data-execution-context]').innerText(),/Resource locked/);
    if(phase==='Running'){
      await panel.getByText('Recovered operation').waitFor();
      assert.doesNotMatch(await panel.innerText(),/Initial operation/);
    }
  }
  Object.assign(task,{execution_phase:null,execution_active:false,current_case_id:null,stop_requested:false});
  Object.assign(tc,{status:'Block',executed_at:'finish',selected:true});
  Object.assign(data,{execution_status:'Block',executed_at:'finish'});
  await refresh();
  await verdict.getByText('Block',{exact:true}).waitFor();
  tc.status='Passed';
  tc.needs_retest=true;
  tc.retest_message='Rerun needed: Case Modified';
  tc.manual_override=data.manual_override={status:'Passed',reason:'Checked manually'};
  await refresh();
  await panel.getByText(/Checked manually/).waitFor();
  assert.match(await panel.innerText(),/Original execution · Block/);
  assert.equal(await verdict.innerText(),'PASS');
  assert.match(await page.locator('[data-execution-context]').innerText(),/Case Modified/);
  await page.locator('[data-execution-case=b]').focus();
  await panel.getByText('Saved peer').waitFor();
  Object.assign(task,{execution_phase:'Running',execution_active:true,current_case_id:'a'});
  Object.assign(tc,{status:'Running',manual_override:null,needs_retest:false,executed_at:null});
  Object.assign(data,{run_id:'new',steps:[{step:1,action:'Fresh operation'}],manual_override:null,executed_at:null});
  await refresh();
  await panel.getByText('Fresh operation').waitFor();
  assert.doesNotMatch(await panel.innerText(),/Recovered operation|Checked manually/);
  Object.assign(task,{execution_phase:null,execution_active:false,current_case_id:null});
  Object.assign(tc,{status:'TBD',manual_override:{status:'TBD',reason:'No measurement'}});
  Object.assign(data,{steps:[],phase:'Empty',has_log:false,run_id:null,manual_override:tc.manual_override,execution_status:null});
  await refresh();
  await panel.getByText(/No measurement/).waitFor();
  assert.ok(await page.locator('[data-open-test-log]').isDisabled());
  assert.equal(await panel.locator('[data-step]').count(),0);
  await page.locator('[data-execution-case=b] .execution-case-name').click();
  await panel.getByText('Saved peer').waitFor();
  assert.deepEqual(errors,[]);
});

test('FAIL maps by stored checkpoint key, skips PASS and drops late details when changing Case',async t=>{
  const {page,tc,task,data,refresh,errors,reads,hold}=await fixture(t);
  Object.assign(task,{execution_phase:null,execution_active:false,current_case_id:null});
  tc.status='Failed';
  data.steps=[{step:1,status:'Completed',action:'Run fixture',outcome:{outcome:'Success'},
    checkpoints:[{key:'x',label:'A',expected:'Value',judgement:'FAIL'},
                 {key:'y',label:'B',expected:'Value',judgement:'FAIL'}]}];
  await refresh();
  const panel=page.locator('[data-step-list]');
  const fail=panel.locator('[data-checkpoint=y] button');
  await fail.waitFor();
  assert.ok(reads.every(v=>v==='?structured=preview'));
  await fail.press('Enter');
  await panel.getByText('Wrong type').waitFor();
  await page.mouse.move(0,0);
  for(const theme of ['dark','light']){
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    await page.waitForFunction(()=>{
      const btn=document.querySelector('.step-check button[aria-expanded=true]');
      return btn && getComputedStyle(btn).color===getComputedStyle(btn.querySelector('svg')).color;
    });
  }
  assert.match(await panel.innerText(),/false/);
  assert.doesNotMatch(await panel.innerText(),/other failure|unrelated/);
  await panel.getByLabel('Next failure').click();
  assert.match(await panel.innerText(),/Zero value/);
  assert.equal(await panel.locator('.preview-details:visible dd').last().innerText(),'0');
  await fail.click();
  assert.equal(await panel.locator('.step-check:visible').count(),2);
  assert.equal(await panel.locator('.preview-details:visible').count(),0);
  await page.locator('[data-execution-case=b]').focus();
  await panel.getByText('Saved peer').waitFor();
  await page.locator('[data-execution-case=a]').focus();
  const release=await hold();
  await Promise.all([page.waitForRequest(r=>r.url().includes('structured=1')),fail.click()]);
  await page.locator('[data-execution-case=b]').focus();
  await panel.getByText('Saved peer').waitFor();
  release();
  await page.waitForTimeout(100);
  assert.doesNotMatch(await panel.innerText(),/Wrong type|Run fixture/);
  assert.deepEqual(errors,[]);
});
