const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {
  pathToFileURL
} = require('node:url');
const {
  chromium
} = require(process.env.BMC_PLAYWRIGHT_MODULE || 'playwright');
const time = '2026-12-23T23:58:59.341234+08:00';
const trap = '診斷 💾 </script><script>window.injected=true</script><img src="https://invalid.test/">';
const source = 'http://reader.test/test_log.html#task=t&case=c';
const rule = '='.repeat(72),
  dash = '-'.repeat(72);
const ev = 'first/EV100',
  other = 'first/EV101';
const base = {
  version: 1,
  view: 'full',
  task_id: 't',
  id: 'c',
  run_id: 'r',
  phase: 'Saved',
  execution_status: 'Failed',
  task_name: 'A/B',
  case_name: 'Reading ' + trap
};
function sample() {
  const http = [dash, 'HTTP evidence #' + ev, 'Request: GET /item', 'Response status: 200', 'Response headers:', JSON.stringify({
    'X-Route': ['token=/bad']
  }, null, 2).replaceAll('\n', '\r\n'), 'Body (original text):', trap, dash];
  const log_text = [...http, ...Array.from({
    length: 53
  }, (_, i) => time + ' - INFO - event ' + i), rule, 'Step 1 | Checkpoint A | Verify', 'Time: 2026-12-23 23:58:59', dash, 'Judgement: FAIL', rule, 'Final result', 'Time: 2026-12-23 23:58:59', dash, 'Result: FAIL'].join('\r\n');
  const rows = Array.from({
    length: 56
  }, (_, i) => ({
    observation_id: 'obs' + i,
    sequence: i + 1,
    timestamp: time,
    target_id: '/item#' + i,
    evidence_pool: i < 5 ? 0 : i < 8 ? 1 : 2,
    judgement: i < 8 ? 'FAIL' : 'PASS',
    reason: trap,
    actual: {
      source: '/item',
      part: String(i),
      value: i < 8 ? 'same' : 'other',
      ...(i === 55 ? {
        late_field: Array.from({
          length: 41
        }, (_, j) => ({
          index: j,
          name: 'row ' + j
        }))
      } : {}),
      diagnostics: i === 0 ? [{
        where: 'X-Route[0]/token',
        token: 'token',
        recorded: '/bad'
      }] : []
    }
  }));
  const facts = [{
    type: 'command',
    stage: 'received',
    tool: 'http',
    method: 'GET',
    uri: '/item',
    position: 0,
    step: 1,
    key: 'get',
    timestamp: time,
    evidence_ids: [ev],
    run_attempt: 0,
    headers: [['X-Route', 'token=/bad']],
    status_code: 200
  }];
  return {
    ...base,
    log_text,
    facts,
    evidence_pools: [[ev], [other], [ev, 'missing/EV100']],
    steps: [{
      step: 1,
      checkpoints: [{
        key: 'verify',
        label: 'A',
        expected: trap,
        observations: rows,
        judgement: 'FAIL'
      }]
    }]
  };
}
async function viewer(t, initial) {
  const browser = await chromium.launch({
    channel: 'chrome'
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const env = {
    page,
    snapshot: initial,
    calls: [],
    errors: [],
    external: []
  };
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => env.errors.push(e.message));
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://reader.test/')) env.external.push(r.url());
  });
  await page.route('http://reader.test/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      env.calls.push(url.pathname + url.search);
      return env.snapshot ? route.fulfill({
        json: env.snapshot
      }) : route.fulfill({
        status: 503
      });
    }
    return route.fulfill({
      path: path.resolve(__dirname, '../static', url.pathname.slice(1))
    });
  });
  return env;
}
async function exercise(p) {
  const cp = p.locator('[data-kind=Checkpoint]');
  await p.locator('#hide-http').click();
  await p.locator('#anomalies optgroup[label=FAIL] option').first().evaluate(o => {
    const select = o.closest('select');
    select.value = o.value;
    select.dispatchEvent(new Event('change'));
  });
  assert.equal(await p.locator('#page').inputValue(), '2');
  await cp.locator('.obs-filter').selectOption('FAIL');
  assert.equal(await cp.locator('.observation').count(), 8);
  assert.deepEqual(await cp.locator('.merged').evaluateAll(cells => cells.map(c => c.rowSpan)), [5, 3]);
  await cp.locator('.ob-id').nth(1).click();
  assert.deepEqual(await cp.locator('.merged').evaluateAll(cells => cells.map(c => c.rowSpan)), [3, 3]);
  assert.ok((await cp.locator('.ob-full').textContent()).includes(trap));
  const link = cp.locator('.ob-full .ev-go');
  await link.focus();
  const scroll = await p.evaluate(() => scrollY);
  await link.press('Enter');
  assert.equal(await p.locator('#page').inputValue(), '1');
  assert.equal(await p.locator('.hint').textContent(), '1 marked');
  assert.match(await p.locator('[data-kind=HTTP] .event-title').textContent(), /EV100.*GET.*200/);
  assert.equal(await p.locator('mark').textContent(), 'token=/bad');
  assert.ok((await p.locator('pre').first().textContent()).includes(trap));
  await p.locator('.ev-back').click();
  assert.equal(await p.locator('#hide-http').getAttribute('aria-pressed'), 'true');
  assert.equal(await cp.locator('.obs-filter').inputValue(), 'FAIL');
  assert.equal(await cp.locator('.ob-full').count(), 1);
  assert.ok(Math.abs((await p.evaluate(() => scrollY)) - scroll) < 2);
  await cp.locator('.obs-filter').selectOption('');
  await cp.locator('.obs-pages').selectOption('50');
  assert.equal(await cp.locator('.observation').count(), 6);
  await cp.locator('.ob-id').last().click();
  const full = cp.locator('.ob-full');
  await full.locator('[aria-label="Next items"]').click();
  await full.locator('[aria-label="Next items"]').click();
  assert.match(await full.textContent(), /row 40/);
  await p.setViewportSize({width:360,height:820});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.setViewportSize({width:1280,height:820});
  assert.equal(await full.locator('.ev-picker option:disabled').getAttribute('value'), 'missing/EV100');
  await full.locator('.ev-picker').selectOption(ev);
  await p.locator('.ev-back').click();
  assert.match(await full.textContent(), /row 40/);
  await p.locator('#collapse').click();
  assert.equal(await cp.locator('details[open]').count(), 0);
  assert.equal(await p.locator('#page').inputValue(), '2');
  await p.locator('#result').click();
  assert.equal(await p.locator('#result').getAttribute('data-bmc-verdict'), 'FAIL');
  assert.equal(await p.evaluate(() => Boolean(window.injected || document.querySelector('img'))), false);
}
test('structured viewer and disconnected file keep every page, EV targets and typed observations', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'reader-'));
  t.after(() => fs.rm(tmp, {
    recursive: true,
    force: true
  }));
  const env = await viewer(t, sample()),
    p = env.page;
  await p.goto(source + '&run=r');
  await exercise(p);
  await p.evaluate(() => {
    window.revoked = [];
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = url => {
      window.revoked.push(url);
      revoke(url);
    };
  });
  env.snapshot = {
    ...base,
    run_id: 'changed'
  };
  const [download] = await Promise.all([p.waitForEvent('download'), p.locator('#export').click()]);
  assert.match(download.suggestedFilename(), /^A_B__Reading .*__test\.html$/);
  const filename = path.join(tmp, 'offline.html');
  await download.saveAs(filename);
  await p.waitForFunction(() => window.revoked.length === 1);
  const html = await fs.readFile(filename, 'utf8');
  const data = JSON.parse(html.split('id="log-data">')[1].split('</script>')[0]);
  assert.equal(data.raw, sample().log_text);
  assert.equal(data.structured.byLabel['1A'].rows.length, 56);
  assert.equal(data.runId, 'r');
  assert.ok(html.includes("default-src 'none'"));
  await p.context().setOffline(true);
  await p.unrouteAll();
  await p.goto(pathToFileURL(filename).href);
  assert.equal(await p.locator('#export,#expand,script[src]').count(), 0);
  await exercise(p);
  assert.deepEqual(env.calls, ['/api/tasks/t/testcases/c/logs?structured=1&if_run=r']);
  assert.deepEqual([...env.external, ...env.errors], []);
});
test('retry, stale identity, interrupted HTTP, ungrouped values and unavailable judgement', async t => {
  const env = await viewer(t, null),
    p = env.page;
  await p.goto(source);
  await p.getByText('Retry').waitFor();
  env.snapshot = {
    ...base,
    id: 'another'
  };
  await p.getByText('Retry').click();
  await p.getByText(/selected execution has changed/).waitFor();
  assert.equal(await p.locator('#export').count(), 0);
  env.snapshot = {
    ...sample(),
    phase: 'Interrupted',
    execution_status: null
  };
  const cp = env.snapshot.steps[0].checkpoints[0];
  cp.observations.forEach(o => delete o.target_id);
  env.snapshot.facts[0].stage = 'uncertain';
  env.snapshot.facts[0].error = {
    kind: 'timeout'
  };
  env.snapshot.facts[0].evidence_ids = [];
  await p.goto(source + '&saved=earlier');
  await p.reload();
  await p.getByText(/selected execution has changed/).waitFor();
  await p.goto(source + '&run=r');
  await p.reload();
  await p.locator('#events').waitFor();
  assert.ok(await p.locator('#result').isDisabled());
  assert.equal(await p.locator('.hint').count(), 0);
  assert.ok((await p.locator('h1').textContent()).includes('Interrupted'));
  await p.locator('#next').click();
  await p.locator('summary').filter({
    hasText: 'timeout'
  }).click();
  assert.match(await p.locator('pre').first().textContent(), /uncertain/);
  await p.locator('[data-kind=Checkpoint] summary').click();
  await p.locator('.ob-grid').waitFor();
  assert.equal(await p.locator('.ob-group,.merged,.ev-go').count(), 0);
  assert.deepEqual(env.errors, []);
});
test('saved observations survive missing text, time and evidence without invented links', async t => {
  const env = await viewer(t, {
    ...base,
    limitations: ['no_journal', 'no_text'],
    steps: [{
      step: 2,
      checkpoints: [{
        key: 'saved',
        label: 'B',
        judgement: 'PASS',
        expected: 'Value retained',
        observations: [{
          observation_id: 'kept',
          judgement: 'PASS',
          actual: false
        }]
      }]
    }]
  });
  const p = env.page;
  await p.goto(source);
  await p.locator('summary').click();
  const row = p.locator('.observation');
  assert.match(await row.textContent(), /kept.*—.*PASS.*false/);
  assert.equal(await p.locator('.ev-go,.ev-picker,.hint').count(), 0);
  assert.ok(await p.locator('#result').isDisabled());
  assert.deepEqual(env.errors, []);
});
