const test=require('node:test'),assert=require('node:assert/strict');
const {isolatedBrowserPage}=require('./isolated_browser_page.cjs');

test('Repository imports validate each file, refresh the target and allow retries',async t=>{
 const page=await isolatedBrowserPage(t),writes=[],errors=[];
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));
 const collection='/api/repository/testcases';
 const created=await page.request.post('/api/repository/folders',{data:{name:'Target'}});
 assert.ok(created.ok(),await created.text());
 const target=(await created.json()).id;
 const folder=page.locator('[data-folder-node="'+target+'"]');
 async function command(action){
  await page.locator('.repository-tools summary').hover();
  await page.locator('[data-action=repo-'+action+']').click();
 }
 async function choose(files){
  await folder.click();
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),command('import')]);
  await chooser.setFiles(files);
 }
 function file(name,label,revision=false){
  const metadata={name:label,schema_version:1,test_method:[{step_number:1,step:'Check 中文'}],
   modified_at:revision?'2026-12-02T10:00:00+08:00':'2026-12-01T10:00:00+08:00'};
  if(revision)Object.assign(metadata,{modify_from:'2026-12-01T10:00:00+08:00',change_summary:['Update step']});
  const text=label?'TEST_CASE = '+JSON.stringify(metadata)+'\ndef run(ctx): pass\n':'invalid';
  return {name,mimeType:'text/x-python',buffer:Buffer.from(text)};
 }
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 await page.route('**'+collection,async route=>{
  if(route.request().method()==='POST'){
   writes.push(route.request().postDataJSON());
   await gate;
  }
  await route.continue();
 });
 await page.goto('/#/repository');
 const files=[file('one.py','First'),file('bad.py'),file('three.PY','Third')];
 const results=page.locator('#repository-import-results'),close=results.locator('[data-import-close]');
 try{
  await choose(files);
  await results.waitFor();
  assert.ok(await close.isDisabled());
  await page.keyboard.press('Escape');
  assert.ok(await results.isVisible());
 }finally{release();}
 await results.locator('[data-import-close]:enabled').waitFor();
 assert.deepEqual(writes.map(w=>w.source),files.map(f=>f.buffer.toString()));
 assert.ok(writes.every(w=>w.folder_id===target));
 assert.match(await results.locator('[data-import-progress]').innerText(),/2 imported, 1 failed, 3 total/);
 assert.match(await results.locator('tbody tr').nth(1).innerText(),/bad.py\s+Failed\s+\S/);
 const rows=page.locator('tr[data-repository-id]');
 assert.equal(await rows.count(),2);
 await close.click();
 await choose([file('retry.py','Retry')]);
 await results.locator('[data-import-close]:enabled').waitFor();
 assert.equal(await rows.count(),3);
 const saved=await (await page.request.get(collection)).json();
 assert.deepEqual(saved.map(c=>c.name).sort(),['First','Retry','Third']);
 assert.ok(saved.every(c=>c.folder_id===target));
 assert.equal(await page.locator('#repository-file-picker').inputValue(),'');
 assert.ok(await page.locator('#repository-file-picker').evaluate(el=>el.multiple));
 await close.click();
 await rows.first().click();
 await rows.last().click({modifiers:['Shift']});
 assert.equal(await page.locator('.repo-selected').count(),3);
 await rows.nth(1).click({modifiers:['Control']});
 assert.equal(await page.locator('.repo-selected').count(),2);
 await rows.first().click({button:'right'});
 assert.equal(await page.locator('.case-context-menu,#repository-table input[type=checkbox]').count(),0);
 await rows.filter({hasText:'First'}).click();
 await command('replace');
 const dialog=page.locator('dialog[open]');
 await dialog.locator('input[type=file]').setInputFiles(file('new.py','First',true));
 await dialog.locator('[data-action=repo-confirm]:enabled').waitFor();
 assert.match(await dialog.innerText(),/First/);
 await page.keyboard.press('Escape');
 await folder.click();
 await command('folder');
 assert.equal(await page.locator('#repository-create-folder-form').getAttribute('data-parent-id'),target);
 await page.keyboard.press('Escape');
 await folder.click();
 await rows.first().click({modifiers:['Control']});
 assert.equal(await page.locator('.repo-selected').count(),4);
 await command('delete');
 assert.equal(await dialog.locator('select').inputValue(),'');
 await dialog.locator('select').selectOption('keep');
 assert.match(await dialog.innerText(),/Folders: 1, Test Cases: 0/);
 await page.keyboard.press('Escape');
 await command('history');
 await dialog.locator('tbody tr').first().waitFor();
 assert.deepEqual(await dialog.locator('th').allTextContents(),['Time','Operator','Change']);
 assert.match(await dialog.innerText(),/Retry/);
 assert.deepEqual(errors,[]);
});
