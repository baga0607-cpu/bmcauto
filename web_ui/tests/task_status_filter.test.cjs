const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const context = {};
context.window = context;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../static/task_management_ui.js'), 'utf8'), context);
const {content, form} = context.TaskManagement;
const statuses = ['Not Scheduled', 'New', 'On-Going', 'Complete', 'Cancel', 'Pending'];
const tasks = statuses.map((task_status, i) => ({
  id:'id-'+i, name:'Board '+i, task_type:'Plan', project_id:'p', project_name:'Project',
  plan_name:'Release', setup:{task_status}
}));

// Keyword search uses Task/Project/SKU/Plan names. Status belongs to the row editor.
const list = query => content(tasks, query, 'list');
const all = list('');
assert.doesNotMatch(all, /data-task-status-filter|Filter Status/);
for (const [i, status] of statuses.entries()) {
  const row = list('Project, Board '+i);
  assert.equal((row.match(/data-task-edit="task_status"/g)||[]).length, 1);
  assert.ok(row.includes('>'+status+'</button>'));
  assert.ok(row.includes('>Board '+i+'</a>'));
}
assert.match(list('Pending'), /No matching Tasks/);
assert.equal(list(''), all);
const create = form([], null);
assert.match(create, /id="manager-status" disabled>/);
assert.match(create, /value="Not Scheduled" selected/);
assert.doesNotMatch(create, /value="New" selected/);
