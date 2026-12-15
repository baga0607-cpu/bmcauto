const test = require('node:test');
const assert = require('node:assert/strict');
const {isolatedBrowserPage} = require('./isolated_browser_page.cjs');

test('Check Version previews selected Plan cases, updates them together and links each adopted revision', async t => {
  const page = await isolatedBrowserPage(t);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  async function request(method, url, data) {
    const response = await page.request[method](url, {data});
    assert.ok(response.ok(), method+' '+url+' '+await response.text());
    return response.json();
  }
  const project = 'Synthetic';
  await request('post','/api/create_project',{project});
  const {plan_id} = await request('post','/api/create_plan',{project,plan_name:'Synthetic_Plan'});
  const projects = await request('get','/api/projects');
  const projectId = projects.projects.find(p => p.name===project).id;
  const plan = '/api/plans/'+plan_id;
  const old = '2026-11-20T08:00:00+08:00', next = '2026-12-01T09:00:00+08:00';
  const pending = [], nameById = new Map();
  for (const name of ['Synthetic A','Synthetic B','Already current']) {
    const declaration = {name,modified_at:old};
    const source = () => 'TEST_CASE = '+JSON.stringify(declaration)+'\ndef execute(client, context=None): pass\n';
    const repo = await request('post','/api/repository/testcases',{source:source()});
    const tc = await request('post',plan+'/repository/testcases',{repository_id:repo.id});
    if (name==='Already current') continue;
    Object.assign(declaration,{modified_at:next,modify_from:old,change_summary:['Updated '+name]});
    const updated = await request('put','/api/repository/testcases/'+repo.id,{
      previous_modified_at:repo.modified_at,source:source()
    });
    pending.push({name,id:tc.id,repositoryId:repo.id,version:updated.modified_at});
    nameById.set(tc.id,name);
  }
  await page.goto('/#/project/'+projectId+'/plans');
  await page.locator('.plan-tools summary').click();
  await page.locator('[data-action=plan-case-versions]').click();
  const dialog = page.locator('dialog[open]').last();
  const all = dialog.locator('[data-version-select-all]');
  await all.waitFor();
  await all.check();
  const item = dialog.locator('[data-version-case="'+pending[1].id+'"]');
  await item.uncheck();
  assert.equal(await all.evaluate(el=>el.indeterminate),true);
  for(const box of [all,item])assert.deepEqual(await box.evaluate(el=>{
    const css=getComputedStyle(el);
    return [css.width,css.height,css.borderTopWidth,css.borderRadius];
  }),['17px','17px','1px','4px']);
  await dialog.locator('[data-version-preview]').click();
  await dialog.locator('[data-version-preview-case]').first().waitFor();
  assert.equal(await dialog.locator('[data-version-preview-case]').count(),1);
  await dialog.locator('[data-version-back]').click();
  await all.check();
  await dialog.locator('[data-version-preview]').click();
  const panels = dialog.locator('[data-version-preview-case]');
  await panels.first().waitFor();
  assert.equal(await panels.count(),2);
  for (const panel of await panels.all()) {
    const name = nameById.get(await panel.getAttribute('data-version-preview-case'));
    const text = await panel.innerText();
    assert.ok(text.includes(name)&&text.includes('2026-11-20')&&text.includes('2026-12-01'),text);
    await panel.locator('[data-toggle-diff]').click();
    assert.match(await panel.locator('pre:visible').innerText(),/-TEST_CASE[\s\S]*\+TEST_CASE/);
  }
  const history = () => request('get',plan+'/history');
  assert.equal((await history()).filter(e=>e.operation==='Update Test Case').length,0);
  const previousBar=await page.locator('#plan-command-bar').elementHandle();
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/repository-updates/confirm')),
    dialog.locator('[data-version-confirm]').click()
  ]);
  assert.ok(response.ok(),await response.text());
  await page.waitForFunction(bar=>!bar.isConnected,previousBar);
  await page.locator('#plan-command-bar summary').hover();
  await page.locator('[data-action=plan-history]').click();
  const rows = page.locator('dialog[open] tbody tr').filter({hasText:'Update Test Case'});
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  for (const {name,repositoryId,version} of pending) {
    const link=rows.getByRole('button',{name,exact:true});
    assert.equal(await link.getAttribute('data-timeline'),repositoryId);
    assert.equal(await link.getAttribute('data-through'),version);
    await link.click();
    const timeline=page.getByRole('dialog',{name:'Case History',exact:true});
    await timeline.getByText('Updated '+name,{exact:true}).waitFor();
    await timeline.locator('[data-action=repo-close]').click();
  }
  const versions=await request('get',plan+'/case-versions');
  assert.equal(versions.length,3);
  assert.ok(versions.every(c=>c.status==='Up to date'));
  assert.deepEqual(errors,[]);
});
