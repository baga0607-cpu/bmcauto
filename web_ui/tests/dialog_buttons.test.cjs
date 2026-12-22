const test = require('node:test');
const assert = require('node:assert/strict');
const {isolatedBrowserPage,saveProjectSkus} = require('./isolated_browser_page.cjs');

test('dialog commands keep page styles isolated and preserve safe keyboard order', async t => {
  const page = await isolatedBrowserPage(t);
  // Apply the media query before opening the modal. A running focus transition
  // can otherwise leak its intermediate color into the resting measurement.
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/#/dashboard');
  const entry = page.locator('[data-action="new-project"]').first();
  await entry.waitFor();
  const pageStyles = () => entry.evaluate(el => {
    const s = getComputedStyle(el);
    return [s.borderRadius, s.height, s.backgroundColor, s.color, s.padding];
  });
  const sheet = page.locator('link[href="/dialog_buttons.css"]');
  const before = await pageStyles();
  await sheet.evaluate(el => { el.disabled = true; });
  assert.deepEqual(await pageStyles(), before);
  await sheet.evaluate(el => { el.disabled = false; });

  const confirm = page.locator('#confirm-dialog');
  await confirm.evaluate(d => d.showModal());
  assert.equal(await page.evaluate(() => document.activeElement.value), 'cancel');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement.value), 'confirm');
  await page.keyboard.press('Escape');

  const create = page.locator('#plan-create-dialog');
  await create.evaluate(d => d.showModal());
  const primary = create.locator('[type=submit]');
  const cancel = create.locator('[data-action=cancel-create-plan]');
  assert.deepEqual(await create.locator('button').allTextContents(), ['Create', 'Cancel']);
  {
    await primary.evaluate(el => el.blur());
    await page.mouse.move(0,0);
    const metrics = () => primary.evaluate(async el => {
      await Promise.all(el.getAnimations().map(animation => animation.finished));
      const s = getComputedStyle(el);
      return [s.backgroundColor,s.color,s.borderRadius,el.offsetWidth,el.offsetHeight];
    });
    const resting = await metrics();
    assert.deepEqual(resting.slice(0,2), ['rgb(255, 255, 255)', 'rgb(23, 99, 65)']);
    assert.equal(resting[2], '999px');
    assert.equal(resting[4], 36);
    await primary.hover();
    const hovering = await metrics();
    assert.deepEqual(hovering.slice(0,2), [resting[1], resting[0]]);
    assert.deepEqual(hovering.slice(2), resting.slice(2));
  }
  await create.evaluate(d => { d.style.width = '300px'; });
  const c = await cancel.boundingBox(), p = await primary.boundingBox();
  assert.equal(c.x, p.x);
  assert.equal(c.width, p.width);
  assert.ok(p.y+p.height <= c.y);
  await page.keyboard.press('Escape');

  const post = async (url,data) => {
    const response = await page.request.post(url,{data});
    assert.ok(response.ok(), await response.text());
    return response.json();
  };
  await post('/api/create_project',{project:'Dialogs'});
  await saveProjectSkus(page,'Dialogs');
  const {plan_id} = await post('/api/create_plan',{project:'Dialogs',sku_id:'a',plan_name:'Dialog Plan'});
  const projects = await (await page.request.get('/api/projects')).json();
  const project = projects.projects.find(p => p.name === 'Dialogs');
  const source = 'TEST_CASE = {"schema_version":1,"test_method":[{"step_number":1,"step":"Probe"}],"name":"Case A","modified_at":"2026-12-01T00:00:00+08:00"}\ndef run(ctx): pass\n';
  const repo = await post('/api/repository/testcases',{source});
  await post('/api/plans/'+plan_id+'/repository/testcases',{repository_id:repo.id});
  await page.goto('/#/project/'+project.id+'/plans');
  await page.locator('[data-plan-folder=""] .repository-folder-name').click();
  await page.locator('[data-action=choose-import-source]').click();
  const workspace = page.locator('#plan-import-workspace-dialog');
  await workspace.locator('[data-import-kind=case] input').first().check();
  await workspace.locator('#plan-import-submit').click();
  const conflict = page.locator('#import-conflict-dialog');
  await conflict.waitFor();
  assert.deepEqual(await conflict.locator('button').allTextContents(),
    ['Overwrite','Skip','Cancel']);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'cancel-import-conflicts');
  await conflict.locator('[data-conflict-choice=skip]').click();
  await conflict.waitFor({state:'hidden'});
  await workspace.waitFor({state:'hidden'});
});

test('floating parameter footer submits its form and keeps a single close action', async t => {
  const page = await isolatedBrowserPage(t);
  await page.goto('/#/dashboard');
  await page.locator('[data-action="new-project"]').first().waitFor();
  await page.evaluate(async () => {
    const definition = {id:'case',name:'Case',settings_revision:0,source:'# fixture',
      metadata:{parameters:{value:{type:'string'}}},settings:{value:'old'}};
    CaseWindows.configure({
      renderFields:() => '<input name="p:value" value="old">',
      api:async (url,method,payload) => {
        if(method==='PUT') window.savedParameter = payload.settings.value;
        return definition;
      }
    });
    await CaseWindows.open('parameters',{kind:'plan',planId:'plan',caseId:'case',name:'Case'});
  });
  const editor = page.locator('[data-case-window=parameters]');
  assert.deepEqual(await editor.locator('footer button').allTextContents(), ['Save','Cancel']);
  await editor.locator('input').fill('edited');
  await editor.locator('footer [type=submit]').click();
  assert.equal(await page.evaluate(() => window.savedParameter), 'edited');
  await editor.locator('[data-window-close]').click();
  await editor.waitFor({state:'detached'});
});

test('Check Version and Case History use the same neutral Close hover', async t => {
  const page = await isolatedBrowserPage(t);
  const post = async (url, data) => {
    const response = await page.request.post(url,{data});
    assert.ok(response.ok(), await response.text());
    return response.json();
  };
  await post('/api/create_project',{project:'Hover'});
  await saveProjectSkus(page,'Hover');
  const {plan_id} = await post('/api/create_plan',{project:'Hover',sku_id:'a',plan_name:'Hover plan'});
  const repo = await post('/api/repository/testcases',{
    source:'TEST_CASE = {"schema_version":1,"test_method":[{"step_number":1,"step":"Probe"}],"name":"Hover case","modified_at":"2026-12-01T00:00:00+08:00"}\ndef run(ctx): pass\n'
  });
  await post('/api/plans/'+plan_id+'/repository/testcases',{repository_id:repo.id});
  const {projects} = await (await page.request.get('/api/projects')).json();
  await page.goto('/#/project/'+projects.find(p=>p.name==='Hover').id+'/plans');
  await page.emulateMedia({reducedMotion:'reduce'});
  const actual = {}, expected = {};
  async function inspect(location) {
    const close = page.locator('dialog[open]').last().getByRole('button',{name:'Close',exact:true});
    await close.hover();
    actual[location] = await close.evaluate(el=>{
      const style=getComputedStyle(el);
      return [style.backgroundColor,style.color];
    });
    expected[location]=['rgb(69, 100, 137)','rgb(255, 255, 255)'];
    await close.click();
  }
  await page.locator('[data-action=plan-case-versions]').click();
  await inspect('Plan Check Version');
  await page.locator('[data-plan-case]').first().click();
  await page.locator('[data-action=plan-case-history]').click();
  await inspect('Plan Case History');
  await page.goto('/#/repository');
  await page.locator('[data-repository-id="'+repo.id+'"]').click();
  await page.locator('#repository-command-bar summary').hover();
  await page.locator('[data-action=view-standard-history]').click();
  await inspect('Repository Case History');
  assert.deepEqual(actual,expected);
});
