const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.env.BMC_PLAYWRIGHT_MODULE || 'playwright');

const asset = name => path.resolve(__dirname, '../static', name);
const codes = ['PASS','C-PASS','FAIL','BLOCK','ERROR'];
const labels = ['PASS','C-PASS','FAIL','Block','Error'];
async function open(t) {
  const browser = await chromium.launch({channel:'chrome'});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport:{width:1366,height:768}});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

test('Judgement aliases are presentation only and lifecycle states never receive a verdict', async t => {
  const page = await open(t);
  await page.addScriptTag({path:asset('judgement.js')});
  const snapshot = await page.evaluate(() => {
    const j = window.BmcJudgement;
    const values = ['Passed','CP','Failed','Block','Error','C-PASS','BLOCKED','__proto__',
      'TBD','NR','SKIP','Running','Interrupted','Completed','<img src=x>',null];
    const before = JSON.stringify(values);
    const el = document.createElement('span');
    const rendered = values.map(value => {
      j.paint(el,value);
      return [el.textContent,el.dataset.bmcVerdict || '',el.childElementCount];
    });
    return {same:before === JSON.stringify(values),order:j.order.map(v=>v.label),rendered};
  });
  assert.equal(snapshot.same,true);
  assert.deepEqual(snapshot.order,labels);
  assert.deepEqual(snapshot.rendered.slice(0,5),labels.map((label,i)=>[label,codes[i],1]));
  assert.deepEqual(snapshot.rendered.slice(5,7),[['C-PASS','C-PASS',1],['Block','BLOCK',1]]);
  for (const [,code,count] of snapshot.rendered.slice(7)) assert.deepEqual([code,count],['',0]);
  assert.equal(snapshot.rendered.at(-2)[0],'<img src=x>');
});

test('Judgement v4 icons, labels, buttons, explicit themes and keyboard states stay scoped', async t => {
  const page = await open(t);
  await page.addScriptTag({path:asset('judgement.js')});
  await page.setContent('<main><span class="status" data-status="FAIL">Other page</span></main>');
  const unrelated = page.locator('main span');
  const color = el => el.evaluate(node=>getComputedStyle(node).color);
  const original = await color(unrelated);
  await page.addStyleTag({content:await page.evaluate(()=>BmcJudgement.styles)});
  assert.equal(await color(unrelated),original);
  await page.addStyleTag({content:`body{margin:0}main{display:none}section{background:#fff;width:790px;padding:24px;display:grid;grid-template-columns:60px 120px repeat(4,125px);gap:14px;align-items:center;justify-items:center}html[data-theme=dark] section{background:#192d42}`});
  await page.evaluate(() => {
    const section = document.createElement('section');
    document.body.append(section);
    for (const {key} of BmcJudgement.order) {
      section.insertAdjacentHTML('beforeend', BmcJudgement.icon(key,true));
      const label = document.createElement('span');
      BmcJudgement.paint(label,key);
      section.append(label);
      for (const state of ['normal','selected','disabled','keyboard']) {
        const button = document.createElement('button');
        button.className = state;
        BmcJudgement.paint(button,key);
        button.disabled = state === 'disabled';
        button.setAttribute('aria-pressed',String(state === 'selected'));
        button.onclick = () => button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed') !== 'true'));
        section.append(button);
      }
    }
  });
  const paths = await page.locator('[role=img] path').evaluateAll(nodes=>nodes.map(x=>x.getAttribute('d')));
  assert.equal(new Set(paths).size,5);
  for (const label of labels) assert.equal(await page.getByRole('img',{name:label,exact:true}).count(),1);
  for (const theme of ['light','dark']) {
    await page.emulateMedia({colorScheme:theme==='light'?'dark':'light'});
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    for (const [i,label] of labels.entries()) {
      const button = page.locator('button.normal').nth(i);
      const rect = await button.boundingBox();
      const initial = await color(button);
      await button.hover();
      assert.notEqual(await color(button),initial);
      assert.equal(await color(button),await color(button.locator('svg')));
      await page.mouse.down();
      assert.match(await button.evaluate(n=>getComputedStyle(n).boxShadow),/inset/);
      await page.mouse.up();
      await page.mouse.move(0,0);
      const outline = node => node.evaluate(el=>[getComputedStyle(el).outlineStyle,getComputedStyle(el).outlineOffset]);
      assert.deepEqual(await outline(button),['solid','-4px']);
      assert.deepEqual(await button.boundingBox(),rect);
      await page.keyboard.press('Space');
      assert.equal(await button.getAttribute('aria-pressed'),'false');
      await page.keyboard.press('Tab');
      const next = page.locator('button.selected').nth(i);
      assert.deepEqual(await outline(next),['dashed','-4px']);
      assert.equal(await page.locator('button.disabled').nth(i).isDisabled(),true);
      assert.equal(await button.innerText(),label);
      await page.keyboard.press('Tab');
    }
    if (process.env.BMC_JUDGEMENT_QA_DIR) await page.locator('section').screenshot({
      path:path.join(process.env.BMC_JUDGEMENT_QA_DIR,theme+'.png')});
  }
});

test('Offline Test Log shares all five verdicts and keeps raw evidence and event order', async t => {
  const page = await open(t);
  for (const name of ['judgement.js','execution_log_html.js']) await page.addScriptTag({path:asset(name)});
  const raw = 'Link: repeated\r\nLink: repeated\r\n觀察 💾\r\n</script><b id="injected">data</b>';
  const html = await page.evaluate(({codes,raw})=>{
    const events = codes.map((status,i)=>({kind:i===4?'Result':'Checkpoint',status,message:'Example '+i,
      time:i===0?'2026-12-01T23:59:59+08:00':'2026-12-02T00:00:01+08:00',start:0,end:raw.length}));
    window.ExecutionLogEvents = {parse:()=>events};
    return ExecutionLogHtml.build({caseName:'Synthetic case',taskName:'QA',raw});
  },{codes:[...codes].reverse(),raw});
  const viewer = await page.context().newPage();
  await viewer.context().setOffline(true);
  await viewer.setContent(html);
  assert.deepEqual(await viewer.locator('#events .bmc-verdict').allTextContents(),[...labels].reverse());
  assert.deepEqual(await viewer.locator('optgroup').evaluateAll(ns=>ns.map(n=>n.label)),labels.slice(1));
  await viewer.locator('#result').click();
  assert.equal(await viewer.locator('details[open] pre').textContent(),raw);
  assert.equal(await viewer.locator('#injected').count(),0);
  assert.equal(await viewer.locator('#result').getAttribute('data-bmc-verdict'),'PASS');
  for (const theme of ['light','dark']) {
    await viewer.emulateMedia({colorScheme:theme});
    assert.equal(await viewer.locator('#events .bmc-glyph').count(),5);
    assert.equal(await viewer.locator('#events .bmc-glyph').first().evaluate(el=>getComputedStyle(el).color),
      theme==='light'?'rgb(167, 112, 0)':'rgb(255, 218, 82)');
    if (process.env.BMC_JUDGEMENT_QA_DIR) await viewer.screenshot({
      path:path.join(process.env.BMC_JUDGEMENT_QA_DIR,'log-'+theme+'.png')});
  }
});

test('Execution reflects each source verdict in its row, monitor and preview without changing selection', async t => {
  const page = await open(t);
  await page.emulateMedia({colorScheme:'dark'});
  const testcases = ['Passed','C-PASS','Failed','Block','Error','TBD'].map((status,i)=>({
    id:'c'+i,tc_name:'Example '+i,script_kind:'single',automation:'automatic',status,selected:i===0
  }));
  const task = {id:'qa',name:'Example Task',task_type:'Test',plan_id:'p',project_id:'p',
    execution_active:false,testcases};
  const projects = [{id:'p',name:'Example',plans:[{id:'p',name:'Plan',folders:[],testcases,tasks:[task]}]}];
  const writes = [];
  await page.route('http://judgement.test/**', route=>{
    const request = route.request(), url = new URL(request.url()).pathname;
    if (request.method() !== 'GET') writes.push(url);
    if (!url.startsWith('/api/')) return route.fulfill({path:asset(url==='/'?'index.html':url.slice(1))});
    const json = url.endsWith('/logs') ? {log_text:'Synthetic evidence'} :
      url.endsWith('/summary') ? task : url==='/api/tasks' ? {tasks:[task]} : {projects};
    return route.fulfill({json});
  });
  await page.goto('http://judgement.test/#/execution');
  const buttons = page.locator('[data-execution-case] [data-action=execution-annotation]');
  await buttons.first().waitFor();
  assert.deepEqual(await page.locator('.monitor-count[data-bmc-verdict]').evaluateAll(
    ns=>ns.map(n=>n.dataset.bmcVerdict)),codes);
  for (const theme of ['light','dark']) {
    if (theme==='dark') await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    for (const [i,label] of [...labels,'NR'].entries()) {
      const row = page.locator('[data-execution-case="c'+i+'"]');
      await row.focus();
      await page.waitForFunction(name=>document.querySelector('[data-execution-verdict]')?.textContent===name,label);
      assert.equal(await row.getAttribute('data-bmc-verdict'),codes[i] || null);
      assert.equal(await page.locator('[data-execution-verdict]').getAttribute('data-bmc-verdict'),codes[i] || null);
      assert.equal(await row.locator('[data-execution-select]').isChecked(),i===0);
      const control = buttons.nth(i);
      const box = await control.boundingBox();
      assert.deepEqual([box.width,box.height],[28,26]);
      if (i===1) assert.equal(await control.evaluate(n=>getComputedStyle(n).color),
        theme==='light'?'rgb(0, 100, 200)':'rgb(119, 190, 255)');
    }
    await page.locator('[data-execution-case=c1]').focus();
    await page.waitForFunction(()=>document.querySelector('[data-execution-verdict]')?.textContent==='C-PASS');
    if (process.env.BMC_JUDGEMENT_QA_DIR) await page.screenshot({
      path:path.join(process.env.BMC_JUDGEMENT_QA_DIR,'execution-'+theme+'.png')});
  }
  assert.deepEqual(writes,[]);
});
