const assert=require('node:assert/strict');

function preview(path,action){
  const [, , ,task_id,,id] = path.split('/');
  return {task_id,id,version:1,view:'preview',phase:'Saved',run_id:task_id+'-'+id,has_log:true,
    steps:[{step:1,action,status:'Completed',checkpoints:[]}]};
}

function snapshot(task,url){
  const tc=task.testcases.find(c=>c.id===url.pathname.split('/')[5]);
  const live=tc.status==='Running';
  const result={...preview(url.pathname,''),task_name:task.name,case_name:tc.tc_name,
    executed_at:tc.executed_at,phase:live?'Running':'Saved',steps:tc.steps||[],
    has_log:Boolean(tc.log_text||tc.steps?.length)};
  if(url.searchParams.get('structured')==='preview')return result;
  assert.equal(url.searchParams.get('structured'),'1');
  assert.equal(url.searchParams.get('if_run'),result.run_id);
  return {...result,view:'full',log_text:tc.log_text||''};
}

async function exportFromViewer(page){
  const [viewer]=await Promise.all([page.context().waitForEvent('page'),page.locator('[data-open-test-log]').click()]);
  assert.equal(await viewer.evaluate(()=>window.opener),null);
  const [file]=await Promise.all([viewer.waitForEvent('download'),viewer.locator('#export').click()]);
  await viewer.close();
  return file;
}
module.exports={preview,snapshot,exportFromViewer};
