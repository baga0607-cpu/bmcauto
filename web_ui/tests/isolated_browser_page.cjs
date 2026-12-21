const {spawn} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

// Each browser scenario receives a fresh Flask service, SQLite database and script root.
async function isolatedBrowserPage(t, {redfishFixture}={}) {
  const root = path.resolve(__dirname, '../..');
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'bmc-ui-'));
  const scripts = path.join(temp, 'scripts');
  await fs.mkdir(scripts);
  if(redfishFixture)await fs.writeFile(path.join(scripts,'redfish.py'),redfishFixture);
  const python = process.env.PYTHON || (process.platform === 'win32'
    ? path.join(root, '.venv/Scripts/python.exe') : 'python3');
  const server = spawn(python, ['-u', '-c', [
    'import sys, threading',
    'from app import app',
    'from werkzeug.serving import make_server',
    // Live SSE readers must not block the Task controls or the attention poll.
    "server = make_server('127.0.0.1', 0, app, threaded=True)",
    'def stop_on_eof():',
    '    sys.stdin.read()',
    '    server.shutdown()',
    'threading.Thread(target=stop_on_eof, daemon=True).start()',
    "print('TEST_PORT', server.server_port, flush=True)",
    'server.serve_forever()'
  ].join('\n')], {cwd:path.join(root, 'web_ui'), windowsHide:true, env:{
    ...process.env, BMC_WEB_UI_WORKSPACE_DIR:temp, BMC_MAIN_PROGRAM_DIR:scripts,
    PYTHONPATH:path.join(root,'main_program')
  }});
  const exited = once(server, 'exit');
  let browser;
  t.after(async () => {
    await browser?.close();
    server.stdin.end();
    await exited;
    await fs.rm(temp, {recursive:true, force:true, maxRetries:3});
  });
  let output = '', errors = '';
  server.stderr.on('data', chunk => { errors = (errors + chunk).slice(-4000); });
  const port = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', () => reject(new Error(errors)));
    server.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/TEST_PORT (\d+)\r?\n/);
      if (match) resolve(Number(match[1]));
    });
  });
  browser = await chromium.launch({channel:'chrome'});
  const page = await browser.newPage({baseURL:'http://127.0.0.1:'+port});
  return page;
}

async function saveProjectSkus(page, name, skus=[{id:'a',name:'Board A'},{id:'b',name:'Board B'}]){
  const {projects}=await (await page.request.get('/api/projects')).json();
  const project=projects.find(p=>p.name===name);
  const url='/api/projects/'+project.id+'/information';
  const {revision,document}=await (await page.request.get(url)).json();
  document.skus=skus;
  const response=await page.request.put(url,{data:{revision,document}});
  if(!response.ok())throw Error(await response.text());
  return project.id;
}

module.exports = {isolatedBrowserPage,saveProjectSkus};
