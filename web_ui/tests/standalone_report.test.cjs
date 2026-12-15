const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {pathToFileURL,fileURLToPath}=require('url');
const {chromium}=require(process.env.BMC_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const root=path.resolve(process.env.BMC_HTML_REPORT_QA||'bmca-runtime/verification/compact-report/html-actual');
 const browser=await chromium.launch({executablePath:process.env.BMC_CHROME_PATH||path.join(process.env.ProgramFiles||'C:/Program Files','Google/Chrome/Application/chrome.exe'),headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],remote=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});
  const start=Date.now();await page.goto(pathToFileURL(path.join(root,'BMC_Report.html')).href);
  assert.equal(await page.locator('details[open]').count(),0);
  const count=await page.locator('.case').count();
  assert.equal(await page.locator('.case-heading .status:visible').count(),count);
  assert.equal(await page.locator('.description').first().isVisible(),false);
  assert.equal(await page.locator('pre,dialog,[data-view]').count(),0);
  assert.ok((await page.locator('body').innerText()).length<30000);
  const collapsedLoadMs=Date.now()-start;
  await page.screenshot({path:path.join(root,'collapsed.png'),fullPage:false});
  const heading=page.locator('.case-heading').first();
  await heading.focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('details[open]').count(),1);
  assert.equal(await page.locator('.description').first().isVisible(),true);
  assert.equal(await page.locator('.test-information').first().isVisible(),true);
  const stamp=page.locator('.test-information time').first();
  assert.match(await stamp.innerText(),/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  assert.deepEqual(await stamp.evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).fontWeight]),
    ['rgb(95, 114, 134)','400']);
  assert.deepEqual(await page.locator('.test-information').first().locator('dt').allTextContents(),['Task Name','Tester','Execution Time','FW Package','Configuration']);
  await heading.click();assert.equal(await page.locator('details[open]').count(),0);
  await heading.click();assert.equal(await page.locator('details[open]').count(),1);
  const font=await page.locator('.case-title').first().evaluate(el=>{const s=getComputedStyle(el);return [s.fontSize,s.fontWeight,s.fontFamily];});
  assert.equal(font[0],'14px');assert.equal(font[1],'600');assert.ok(font[2].includes('Segoe UI'));
  const open=page.locator('a[target=_blank]').first(),href=await open.getAttribute('href');
  assert.ok(fs.readFileSync(fileURLToPath(new URL(href,page.url()))).length>0);
  const [popup]=await Promise.all([page.waitForEvent('popup'),open.click()]);await popup.waitForLoadState();
  assert.ok(popup.url().includes('/logs/'));await popup.close();
  await page.screenshot({path:path.join(root,'expanded.png'),fullPage:false});
  await page.evaluate(()=>{window.printCalls=0;window.print=()=>{window.printCalls++;window.dispatchEvent(new Event('beforeprint'));};});
  await page.locator('#print-report').click();assert.equal(await page.evaluate(()=>window.printCalls),1);
  assert.equal(await page.locator('details[open]').count(),await page.locator('details').count());
  await page.pdf({path:path.join(root,'browser-print.pdf'),format:'A4',printBackground:true});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('details[open]').count(),1);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log('PASS: offline HTML, collapsed cases, no log content in report, separate attachment file/tab, print details and restored state; load ms',collapsedLoadMs);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
