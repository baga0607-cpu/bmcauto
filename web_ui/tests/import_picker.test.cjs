const test = require('node:test');
const assert = require('node:assert/strict');
const {isolatedBrowserPage,saveProjectSkus} = require('./isolated_browser_page.cjs');

test('Import picker copies checked structure and separates disclosure from selection', async t => {
  const page = await isolatedBrowserPage(t);
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  async function post(url, data) {
    const response = await page.request.post(url, {data});
    assert.ok(response.ok(), await response.text());
    return response.json();
  }
  await post('/api/create_project', {project:'Picker'});
  await saveProjectSkus(page,'Picker');
  const {plan_id} = await post('/api/create_plan', {project:'Picker',sku_id:'a',plan_name:'Target'});
  const otherPlan = await post('/api/create_plan', {project:'Picker',sku_id:'b',plan_name:'Source'});
  const {projects} = await (await page.request.get('/api/projects')).json();
  const folder = await post('/api/repository/folders', {name:'Redfish'});
  const cases = [];
  for (const name of ['A','B']) {
    cases.push(await post('/api/repository/testcases', {
      folder_id:folder.id,
      source:"TEST_CASE = {'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name': '"+name+"'}\ndef run(ctx): pass\n"
    }));
  }
  await page.goto('/#/project/'+projects[0].id+'/plan/'+plan_id);
  await page.locator('[data-plan-folder=""] .repository-folder-name').click();
  const entry = page.locator('[data-action="choose-import-source"]');
  const background = await page.locator('#plan-case-list').elementHandle();
  const backgroundMarkup = await background.evaluate(el=>el.outerHTML);
  await page.route('**/api/repository/testcases', route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Source unavailable'})}));
  await entry.click();
  const dialog = page.locator('#plan-import-workspace-dialog');
  await dialog.waitFor({state:'visible'});
  await page.locator('#toast-popup [role=alert]:visible').waitFor();
  assert.equal(await page.locator('#toast-popup [role=alert]').innerText(), 'Source unavailable');
  await dialog.locator('[data-action="close-import-source"]').click();
  assert.equal(await background.evaluate(el=>el.isConnected), true, 'Cancel preserves Plan DOM');
  await page.unroute('**/api/repository/testcases');
  await entry.click();
  await dialog.locator('#import-workspace-source').waitFor();
  assert.equal(await background.evaluate(el=>el.isConnected), true, 'Opening Import preserves the Plan DOM');
  assert.equal(await page.locator('#plan-case-list').evaluate(el=>el.outerHTML), backgroundMarkup);
  await page.route('**/api/projects', route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Plan source unavailable'})}));
  await dialog.locator('#import-workspace-source').selectOption('plan:'+otherPlan.plan_id);
  await page.locator('#toast-popup [role=alert]:visible').waitFor();
  assert.equal(await page.locator('#toast-popup [role=alert]').innerText(), 'Plan source unavailable');
  assert.equal(await dialog.locator('#import-workspace-source').inputValue(), 'repository');
  await page.unroute('**/api/projects');
  const row = dialog.locator('[data-import-id="'+folder.id+'"]');
  const caseRow = id => dialog.locator('[data-import-kind="case"][data-import-id="'+id+'"]');
  if (await row.locator('[aria-expanded]').getAttribute('aria-expanded') === 'false') {
    await row.locator('[aria-expanded]').click();
  }
  const firstCase = caseRow(cases[0].id);
  const bounds = await firstCase.boundingBox();
  const checkbox = firstCase.locator('input');
  assert.deepEqual(await checkbox.evaluate(el=>{
    const css=getComputedStyle(el);
    return [css.width,css.height,css.borderTopWidth,css.borderRadius];
  }),['17px','17px','1px','4px']);
  await checkbox.check();
  assert.deepEqual(await checkbox.evaluate(el=>[
    getComputedStyle(el).backgroundColor,getComputedStyle(el,'::after').borderLeftColor
  ]),['rgb(69, 100, 137)','rgb(255, 255, 255)']);
  await checkbox.uncheck();
  const nextBounds = await caseRow(cases[1].id).boundingBox();
  assert.ok(Math.abs(bounds.y + bounds.height - nextBounds.y) < 1, 'Case rows must meet without gaps');
  const caption = await firstCase.locator('.import-pick-name').boundingBox();
  for (let y = Math.ceil(bounds.y); y < bounds.y + bounds.height; y++) {
    const hitId = await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-import-kind="case"]')?.dataset.importId,{x:caption.x+3,y});
    assert.ok(cases.some(c=>c.id===hitId), 'Every boundary pixel belongs to a case row');
    const hitBox = caseRow(hitId).locator('input');
    await page.mouse.click(caption.x + 3, y);
    assert.equal(await hitBox.isChecked(), true, 'Row must select at y='+y);
    await page.mouse.click(caption.x + 3, y);
    assert.equal(await hitBox.isChecked(), false, 'Row must deselect at y='+y);
  }
  for (const x of [bounds.x+2, bounds.x+bounds.width-2]) {
    await page.mouse.click(x, bounds.y+bounds.height/2);
    assert.equal(await firstCase.locator('input').isChecked(), true, 'Blank row area must select');
    await page.mouse.click(x, bounds.y+bounds.height/2);
    assert.equal(await firstCase.locator('input').isChecked(), false, 'Blank row area must deselect');
  }
  const folderBounds = await row.boundingBox();
  const folderBox = await row.locator('input').boundingBox();
  const folderName = await row.locator('.import-pick-name').boundingBox();
  const arrow = await row.locator('[aria-expanded]').boundingBox();
  for (const y of [folderBounds.y+1, folderBounds.y+folderBounds.height/2, folderBounds.y+folderBounds.height-1]) {
    for (const x of [folderBox.x+folderBox.width/2, folderName.x+2, folderBounds.x+folderBounds.width-2]) {
      await page.mouse.click(x,y);
      assert.equal(await row.locator('input').isChecked(), true, 'Selection segment selects across full height');
      assert.equal(await row.locator('[aria-expanded]').getAttribute('aria-expanded'), 'true');
      await page.mouse.click(x,y);
      assert.equal(await row.locator('input').isChecked(), false);
    }
    for (const x of [folderBox.x+folderBox.width+1, arrow.x+arrow.width/2, folderName.x-1]) {
      await page.mouse.click(x,y);
      assert.equal(await row.locator('[aria-expanded]').getAttribute('aria-expanded'), 'false', 'Disclosure segment collapses across full height');
      assert.equal(await row.locator('input').isChecked(), false);
      await page.mouse.click(x,y);
      assert.equal(await row.locator('[aria-expanded]').getAttribute('aria-expanded'), 'true');
    }
  }
  await row.locator('.import-pick-name').click();
  assert.equal(await dialog.locator('#import-selected-count').textContent(), 'Selected Folders: 1 / Cases: 2');
  await caseRow(cases[1].id).locator('input').uncheck();
  assert.equal(await row.locator('input').isChecked(), true);
  assert.equal(await dialog.locator('#import-selected-count').textContent(), 'Selected Folders: 1 / Cases: 1');
  await row.locator('.import-pick-indent').click();
  assert.equal(await row.locator('[aria-expanded]').getAttribute('aria-expanded'), 'false');
  assert.equal(await row.locator('input').isChecked(), true);
  await row.locator('[aria-expanded]').press('Enter');
  await page.locator('#import-cases-title').click();
  const color = r => r.locator('td').evaluate(el => getComputedStyle(el).backgroundColor);
  assert.equal(await color(caseRow(cases[0].id)), await color(caseRow(cases[1].id)));
  await caseRow(cases[0].id).locator('.import-pick-name').hover();
  assert.notEqual(await color(caseRow(cases[0].id)), await color(caseRow(cases[1].id)));
  const importUrl='**/api/plans/'+plan_id+'/import-cases';
  await page.route(importUrl, route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Import test failure'})}));
  await dialog.locator('#plan-import-submit').click();
  await page.locator('#toast-popup [role=alert]:visible').waitFor();
  assert.equal(await page.locator('#toast-popup [role=alert]').innerText(), 'Import test failure');
  assert.equal(await page.locator('#toast-popup').evaluate(el=>el.matches(':popover-open')), true);
  assert.equal(await page.locator('#toast-popup').evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}), true, 'Toast is above the modal');
  assert.equal(await caseRow(cases[0].id).locator('input').isChecked(), true);
  assert.equal(await dialog.locator('#plan-import-submit').isEnabled(), true);
  assert.equal(await background.evaluate(el=>el.isConnected), true);
  await page.unroute(importUrl);
  await dialog.locator('#plan-import-submit').click();
  await dialog.waitFor({state:'detached'});
  const result = await (await page.request.get('/api/projects')).json();
  const plan = result.projects.flatMap(p => p.plans).find(p => p.id === plan_id);
  assert.deepEqual(plan.folders.map(f => f.name), ['Redfish']);
  assert.deepEqual(plan.testcases.map(c => c.tc_name), ['A']);
  assert.equal(plan.testcases[0].folder_id, plan.folders[0].id);
  assert.deepEqual(errors, []);
});
