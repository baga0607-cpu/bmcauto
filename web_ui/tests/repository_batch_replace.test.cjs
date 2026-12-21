const test = require('node:test');
const assert = require('node:assert/strict');
const {isolatedBrowserPage} = require('./isolated_browser_page.cjs');

test('Replace previews every file and links each Activity Log row to its Case History', async t => {
  const page = await isolatedBrowserPage(t);
  const collection = '/api/repository/testcases';
  const names = ['Synthetic Alpha', 'Synthetic Beta'];
  function source(name, day) {
    const fields = {name, modified_at:'2026-12-0'+day+'T10:00:00+08:00'};
    if (day === 2) Object.assign(fields, {
      modify_from:'2026-12-01T10:00:00+08:00', change_summary:['Revise '+name]
    });
    return 'TEST_CASE = '+JSON.stringify({schema_version:1,test_method:[{step_number:1,step:"Probe"}],...fields})+'\ndef run(ctx): pass\n';
  }
  for (const name of names) {
    const added = await page.request.post(collection, {data:{source:source(name,1)}});
    assert.equal(added.status(),201,await added.text());
  }
  const files = names.map((name,i) => ({
    name:i+'.py', mimeType:'text/x-python', buffer:Buffer.from(source(name,2))
  }));
  await page.goto('/#/repository');
  await page.locator('[data-repository-id]').first().waitFor();
  await page.locator('.repository-tools summary').click();
  await page.locator('[data-action=repo-replace]').click();
  const dialog = page.locator('dialog[open]').last();
  const picker = dialog.locator('input[type=file]');
  const confirm = dialog.locator('[data-action=repo-confirm]');
  // A second file with an unmatched name must block the entire batch.
  const invalid = {...files[1], buffer:Buffer.from(source('Unknown case',2))};
  async function preview(inputs) {
    await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/replacements/preview')),
      picker.setInputFiles(inputs)
    ]);
  }
  await preview([files[0], invalid]);
  assert.equal(await confirm.isDisabled(),true);
  await preview(files);
  await dialog.locator('[data-action=repo-confirm]:enabled').waitFor();
  const previewText = await dialog.innerText();
  for (const day of ['2026-12-01','2026-12-02']) assert.ok(previewText.includes(day));
  const diffs = dialog.getByRole('button',{name:'Show Diff'});
  assert.equal(await diffs.count(),2);
  for (const name of names) {
    await diffs.first().click();
    assert.ok((await dialog.innerText()).includes('+TEST_CASE'));
    assert.ok((await dialog.innerText()).includes('Revise '+name));
  }
  const before = await (await page.request.get('/api/repository/history')).json();
  assert.equal(before.filter(entry => entry.operation === 'replace').length,0);
  const previousBar=await page.locator('#repository-command-bar').elementHandle();
  const [saved] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/replacements/confirm')), confirm.click()
  ]);
  assert.equal(saved.status(),200,await saved.text());
  await page.waitForFunction(bar=>!bar.isConnected,previousBar);
  await page.locator('#repository-command-bar summary').hover();
  await page.locator('[data-action=repo-history]').click();
  const rows = page.locator('dialog[open] tbody tr').filter({hasText:'Replace Test Case'});
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  for (const name of names) {
    await rows.getByRole('button',{name,exact:true}).click();
    const timeline = page.locator('dialog[open]').last();
    await timeline.getByText('Revise '+name,{exact:true}).first().waitFor();
    await timeline.locator('[data-action=repo-close]').first().click();
  }
});
