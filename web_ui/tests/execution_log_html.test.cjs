const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.BMC_PLAYWRIGHT_MODULE || 'playwright');

test('exported HTML pages and expands exact log evidence offline', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmca-log-export-'));
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const builder = await browser.newPage();
    await builder.addScriptTag({path:path.resolve(__dirname, '../static/judgement.js')});
    await builder.addScriptTag({path:path.resolve(__dirname, '../static/execution_log_html.js')});
    const caseName = 'RF "Case" </script><i id=unexpected> 💾';
    const taskName = 'Task & <QA>';
    let raw = '';
    const events = [];
    for (let i = 0; i < 108; i++) {
      const message = 'Event ' + i + (i === 51 ? ' </script><i id=unexpected>' : '');
      const start = raw.length;
      raw += message + '\r\n  診斷 💾 & evidence\t' + i + (i === 107 ? '' : '\n');
      const event = {start, end:raw.length, time:'12:05:30', kind:'HTTP', message, status:''};
      if (i === 0) Object.assign(event, {time:'2026-12-07T23:05:30Z', status:'BLOCK'});
      if (i === 51) Object.assign(event, {kind:'Checkpoint', status:'FAIL', anomalies:['FAIL','C-PASS']});
      if (i === 99) Object.assign(event, {kind:'Checkpoint', status:'BLOCK'});
      if (i === 107) Object.assign(event, {kind:'Result', status:'FAIL'});
      events.push(event);
    }
    // A fixed parser result makes the export contract test independent of text heuristics.
    const html = await builder.evaluate(({caseName, taskName, raw, events}) => {
      window.ExecutionLogEvents = {parse:input => {
        if (input !== raw) throw Error('Unexpected parser input');
        return events;
      }};
      return window.ExecutionLogHtml.build({caseName, taskName, raw});
    }, {caseName, taskName, raw, events});
    const filename = path.join(dir, 'test-log.html');
    await fs.writeFile(filename, html);
    const offline = await browser.newContext({offline:true});
    const page = await offline.newPage();
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/i.test(request.url())) external.push(request.url()); });
    await page.goto(pathToFileURL(filename).href);
    await page.keyboard.press('Tab');
    assert.ok(await page.locator(':focus-visible').first().evaluate(el=>{
      const s=getComputedStyle(el);
      return s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)+parseFloat(s.outlineOffset)<=0;
    }));
    assert.equal(await page.locator('h1').textContent(), caseName);
    assert.ok((await page.title()).includes(taskName));
    assert.deepEqual(await page.locator('nav button,nav input,nav select').evaluateAll(els => els.map(el => el.id)),
      ['prev','page','next','hide-http','collapse','anomalies','result']);
    assert.equal(await page.locator('#unexpected').count(), 0);
    assert.equal(await page.locator('#events tr').count(), 50);
    assert.equal(await page.locator('#events pre').count(), 0);
    assert.deepEqual(await page.locator('th').allTextContents(), ['Time','Type','Message']);
    const firstTime = page.locator('#events tr').first().locator('td').first();
    assert.equal(await firstTime.textContent(), '07:05:30');
    assert.equal(await firstTime.getAttribute('title'), '2026-12-07T23:05:30Z');
    assert.equal(await page.locator('#page-count').textContent(), '/ 3');
    assert.equal(await page.locator('#prev').isDisabled(), true);
    assert.deepEqual(await page.locator('#anomalies optgroup').evaluateAll(groups =>
      groups.map(group => [group.label, [...group.children].map(option => option.value)])),
    [['C-PASS',['51']],['FAIL',['51','107']],['Block',['0','99']],['Error',['No events']]]);

    const currentEvidence = index => page.locator('#events [data-index="' + index + '"] details[open] pre');
    await page.locator('#anomalies').selectOption('51');
    assert.equal(await page.locator('#page').inputValue(), '2');
    assert.equal(await currentEvidence(51).textContent(), raw.slice(events[51].start, events[51].end));
    assert.equal(await page.locator('#unexpected').count(), 0);
    await page.locator('#result').click();
    assert.equal(await page.locator('#page').inputValue(), '3');
    assert.equal(await currentEvidence(107).textContent(), raw.slice(events[107].start));
    assert.equal(await page.locator('#next').isDisabled(), true);
    await page.locator('#anomalies').selectOption('0');
    assert.equal(await page.locator('#page').inputValue(), '1');
    assert.equal(await currentEvidence(0).count(), 1);
    await page.locator('#result').click();
    await page.locator('#prev').click();
    assert.equal(await currentEvidence(51).count(), 1);

    await page.locator('#page').fill('1');
    await page.locator('#page').press('Enter');
    async function openCurrentPage(){
      await page.locator('#events details').evaluateAll(items=>items.forEach(item=>item.open=true));
      await page.waitForFunction(()=>[...document.querySelectorAll('#events details')].every(d=>d.querySelector('pre')));
    }
    const parts = [];
    for (let p = 1; p <= 3; p++) {
      assert.equal(await page.locator('#page').inputValue(), String(p));
      await openCurrentPage();
      parts.push(...await page.locator('#events pre').allTextContents());
      assert.ok(await page.locator('#events tr').count() <= 50);
      if (p < 3) await page.locator('#next').click();
    }
    assert.equal(parts.length, events.length);
    assert.equal(parts.join(''), raw);
    await page.locator('#collapse').click();
    await page.locator('#prev').click();
    assert.equal(await page.locator('details[open],pre').count(), 0);
    await page.setViewportSize({width:360,height:720});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    const empty = await builder.evaluate(() => {
      window.ExecutionLogEvents = {parse:() => []};
      return window.ExecutionLogHtml.build({caseName:'Empty',taskName:'QA',raw:''});
    });
    await fs.writeFile(filename, empty);
    await page.reload();
    assert.equal(await page.locator('#empty').isVisible(), true);
    assert.equal(await page.locator('#anomalies optgroup:disabled option:disabled').count(), 4);
    for (const id of ['prev','next','hide-http','anomalies','result','collapse']) {
      assert.equal(await page.locator('#' + id).isDisabled(), true);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);

    // Exercise the actual parser-to-export boundary with logger framing as well.
    await builder.addScriptTag({path:path.resolve(__dirname, '../static/execution_log_events.js')});
    const section = '='.repeat(72), rule = '-'.repeat(72);
    const realLog = [
      ...Array.from({length:51}, (_, i) => '2026-12-07T23:00:00Z - INFO - Message ' + i),
      section, 'Step 1 | Checkpoint A | Example', 'Time: 2026-12-08 07:00:01', rule,
      'Actual: </script><i id=unexpected> 💾', 'Judgement: C-PASS',
      section, 'Final result', 'Time: 2026-12-08 07:00:02', rule, 'Result: C-PASS'
    ].join('\r\n');
    await fs.writeFile(filename, await builder.evaluate(raw =>
      window.ExecutionLogHtml.build({caseName:'Integration',taskName:'QA',raw}), realLog));
    await page.reload();
    assert.equal(await page.locator('#anomalies optgroup[label="C-PASS"] option:enabled').count(), 2);
    await page.locator('#result').click();
    assert.equal(await page.locator('#page').inputValue(), '2');
    assert.match(await page.locator('details[open] pre').textContent(), /Result: C-PASS$/);
    await openCurrentPage();
    const tail = await page.locator('#events pre').allTextContents();
    await page.locator('#prev').click();
    await openCurrentPage();
    assert.equal([...await page.locator('#events pre').allTextContents(), ...tail].join(''), realLog);
    assert.equal(await page.locator('#unexpected').count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  } finally {
    await browser.close();
    await fs.rm(dir, {recursive:true, force:true});
  }
});
