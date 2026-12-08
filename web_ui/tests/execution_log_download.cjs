const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

async function exportedLogRaw(download) {
  assert.match(download.suggestedFilename(), /\.html$/i);
  const html = await fs.readFile(await download.path(), 'utf8');
  const data = html.match(/<script type="application\/json" id="log-data">([\s\S]*?)<\/script>/);
  assert.ok(data, 'Exported HTML contains the offline log payload');
  return JSON.parse(data[1]).raw;
}

module.exports = {exportedLogRaw};
