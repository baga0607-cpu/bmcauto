const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../static/workbench.js'), 'utf8');
const TaipeiTime=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../static/taipei_time.js'),'utf8')+'\nTaipeiTime');
const renderAll = vm.runInNewContext(source.slice(source.indexOf('function historyDetails('),
  source.indexOf('async function showCaseHistory(')) + '\nhistoryRows', {escape: String,TaipeiTime});
const render=(entry,names,directory,order)=>renderAll([entry],names,directory,new Map([[entry,order]]));
const recover=vm.runInNewContext(source.slice(source.indexOf('function recoverRepositoryOrders('),
  source.indexOf('function historyDetails('))+'\nrecoverRepositoryOrders');
function assertMove(html,name,from,start,to,end){
  const at=html.indexOf('>'+name+'</span><dl');
  assert.notEqual(at,-1);
  const item=html.slice(at,html.indexOf('</dl>',at));
  assert.ok(item.includes('<dt>From</dt><dd><span data-no-translate>'+from+'</span> · position '+start+'</dd>'));
  assert.ok(item.includes('<dt>To</dt><dd><span data-no-translate>'+to+'</span> · position '+end+'</dd>'));
}

test('first manual order uses historical automatic order, including numeric Case names',()=>{
  const folder='BMC/Compliance_Redfish';
  const imported={operation:'import',changes:['10','2','1'].map(id=>({item:id,after:{name:'Case '+id,folder}}))};
  const manual=order=>({operation:'move',changes:[{item:'order:folder',before:null,after:{folder,order}}]});
  const same=manual(['1','2','10']),changed=manual(['2','1','10']);
  for(const [entry,expected] of [[same,/No position change/],[changed,/<dt>From<\/dt>.*position 1.*<dt>To<\/dt>.*position 0/]]){
    const saved=recover([entry,imported]).get(entry);
    assert.match(render(entry,new Map(),null,saved),expected);
  }
  assert.equal(recover([same]).has(same),false);
});
test('older Sort reports the folder whose saved order was cleared',()=>{
  const entry={operation:'resort',changes:[{item:'order:folder',before:{folder:'BMC/Compliance_Redfish',order:['A','B']},after:null}]};
  const html=render(entry,new Map());
  assert.match(html,/Sort<\/strong> · BMC\/Compliance_Redfish/);
  assert.doesNotMatch(html,/Folder not recorded/);
});
test('legacy cross-folder moves use the displayed sibling positions before and after each transaction',()=>{
  const parent='BMC/Network',child=parent+'/aaa';
  const record=folder=>({name:'Case 2',folder});
  const init={operation:'import',changes:[
    {item:'p',before:null,after:{folder_path:parent,position:0}},
    {item:'f',before:null,after:{folder_path:child,position:0}},
    ...['1','2','3'].map(id=>({item:id,before:null,after:{name:'Case '+id,folder:parent}}))
  ]};
  const into={operation:'case_move',changes:[{item:'2',before:record(parent),after:record(child)}]};
  const back={operation:'move',changes:[{item:'2',before:record(child),after:record(parent)},
    {item:'order:p',before:null,after:{folder:parent,order:['1','3','2']}}]};
  const recovered=recover([back,into,init]);
  assertMove(render(into,new Map(),null,recovered.get(into)),'Case 2',parent,2,child,0);
  assertMove(render(back,new Map(),null,recovered.get(back)),'Case 2',child,0,parent,3);
});

test('old Repository move with two swapped neighbours reports the recorded result without guessing which Case was dragged',()=>{
  const before={folder:'BMC/Compliance_Redfish',order:['002','001','003']};
  const after={...before,order:['001','002','003']};
  const html=render({operation:'move',time:'2026-12-03 11:48:57',changes:[{item:'order:folder',before,after}]},new Map([['001','RF-01-001'],['002','RF-01-002']]));
  assert.match(html,/<td class="timestamp">2026-12-03 11:48:57<\/td><td>—<\/td>/);
  assertMove(html,'RF-01-001',before.folder,1,after.folder,0);
  assertMove(html,'RF-01-002',before.folder,0,after.folder,1);
  assert.doesNotMatch(html,/003/);
});

test('legacy deletion shows the deleted folder and the repositioned sibling', () => {
  const changes = [
    {item:'sibling', before:{folder_path:'BMC/Compliance_Redfish',position:1}, after:{folder_path:'BMC/Compliance_Redfish',position:0}},
    {item:'deleted', before:{folder_path:'BMC/bbb',position:0}, after:null}
  ];
  const html = render({operation:'delete',changes}, new Map());
  assert.match(html, /Delete folder.*BMC\/bbb.*position · 0/s);
  assertMove(html,'BMC/Compliance_Redfish','BMC/Compliance_Redfish',1,'BMC/Compliance_Redfish',0);
});

test('moving a selected row keeps it separate from a sibling with the same detail', () => {
  const changes = ['Sibling','Selected'].map(item => ({kind:'Test Case',item,before:{position:2},
    after:{position:1},direct:item==='Selected'}));
  const html = render({operation:'Move items',changes}, new Map());
  assertMove(html,'Selected','—',2,'—',1);
  assert.match(html,/Sibling/);
});

test('batch moves share one time, operator and heading and retain each path on a separate line',()=>{
  const subjects=['RF-01-001','RF-01-002'].map((item,i)=>({kind:'Test Case',item,move:{
    source:{path:'BMC/A',position:i},destination:{path:i?'BMC/B':'BMC/A',position:1-i}}}));
  const html=render({operation:'Move items',time:'2026-12-03 11:35:26',operator:'QA',changed_items:subjects},new Map());
  assert.equal((html.match(/<tr><td class="timestamp">2026-12-03 11:35:26<\/td><td>QA<\/td>/g)||[]).length,1);
  assert.equal((html.match(/class="history-change"/g)||[]).length,2);
  assert.equal((html.match(/<strong>Move Case<\/strong>/g)||[]).length,1);
  assertMove(html,'RF-01-001','BMC/A',0,'BMC/A',1);
  assertMove(html,'RF-01-002','BMC/A',1,'BMC/B',0);
});

test('import history shows the recorded source and written destination and preserves older entries',()=>{
  const item={kind:'Test Case',item:'Probe',before:{parameters:{limit:30}},after:{parameters:{limit:60},action:'Overwrite'}};
  const entry={operation:'Import Test Cases',import_origin:{type:'plan',name:'Plan B'},changed_items:[item]};
  assert.match(render(entry,new Map()),/Imported from Plan · Plan B/);
  item.import_case={action:'overwrite',source_path:'BMC/Lab/Probe',destination_plan:'Plan A',destination_path:'BMC/Suite/Probe'};
  const html=render(entry,new Map());
  assert.match(html,/<strong>Overwrite Case<\/strong>.*From.*Plan B · BMC\/Lab\/Probe.*To.*Plan A · BMC\/Suite\/Probe.*limit · 30 → 60/s);
  assert.doesNotMatch(html,/Imported from|action · Overwrite/);
});

test('a move has no timeline link even when Plan or Repository history is available',()=>{
  const item={kind:'Test Case',item:'Case A',identity:'a',move:{source:{path:'BMC',position:0},destination:{path:'BMC/Z',position:1}}};
  const directory=new Map([['a',{}]]);
  for(const row of [item,{...item,case_history:{repository_id:'a',through:'v1'}}]){
    assert.doesNotMatch(render({operation:'move',changed_items:[row]},new Map(),directory),/data-timeline|<button/);
  }
});

test('only Case version updates link to the revision recorded by that event',()=>{
  const directory=new Map([['a',{}]]);
  const updated={kind:'Test Case',item:'Case A',identity:'a',before:{version:'v1'},after:{version:'v2'}};
  const reference={repository_id:'repo-a',through:'v2'};
  const row=(operation,item)=>render({operation,changed_items:[item]},new Map(),directory);
  assert.match(row('replace',updated),/data-timeline="a" data-through="v2"/);
  assert.match(row('Update Test Case',{...updated,case_history:reference}),/data-timeline="repo-a" data-through="v2"/);
  for(const operation of ['replace','Update Test Case']){
    assert.doesNotMatch(row(operation,{...updated,case_history:reference,before:{name:'Old'},after:{name:'New'}}),/data-timeline/);
  }
  for(const operation of ['import','Import Test Cases','delete','Edit Case Note','Update Parameters']){
    assert.doesNotMatch(row(operation,{...updated,case_history:reference}),/data-timeline/);
  }
});

test('separate entries group by displayed second, operator and action',()=>{
  const entry=(time,operator,operation,item)=>({time,operator,operation,changed_items:[{kind:'Test Case',item}]});
  const rows=[
    entry('2026-12-03T03:35:26.920Z','QA','move','First'),
    entry('2026-12-03T03:35:26.700Z','QA','delete','Deleted'),
    entry('2026-12-03T11:35:26.101+08:00','QA','move','Second'),
    entry('2026-12-03T03:35:26.010Z','Other','move','Third'),
    entry('2026-12-03T03:35:25.990Z','QA','move','Fourth')
  ];
  const html=renderAll(rows,new Map(),null,new Map());
  const groups=html.match(/<tr>.*?<\/tr>/gs);
  assert.equal(groups.length,4);
  assert.match(groups[0],/Move Case.*First.*Second/);
  assert.match(groups[1],/Delete Case.*Deleted/);
  assert.match(groups[2],/Other.*Third/);
  assert.match(groups[3],/11:35:25.*Fourth/);
});

test('mixed deletions group Cases and folders separately and keep relocated Cases under Move Case',()=>{
  const removed=[
    {kind:'Test Case',item:'Case A',before:{name:'Case A'},after:{}},
    {kind:'Folder',item:'BMC/Old',before:{path:'BMC/Old'},after:{}},
    {kind:'Test Case',item:'Case B',before:{name:'Case B'},after:{}},
    {kind:'Test Case',item:'Kept',before:{folder:'BMC/Old',position:0},after:{folder:'BMC',position:0}}
  ];
  for(const entry of [{operation:'delete',changed_items:removed},{operation:'Delete items',changes:removed}]){
    const html=render({...entry,deletion_reason:'Retired'},new Map());
    const rows=html.match(/<tr>.*?<\/tr>/gs);
    assert.equal(rows.length,3);
    assert.match(rows[0],/Delete Case<\/strong>.*Case A.*Case B/);
    assert.match(rows[1],/Delete folder<\/strong>.*BMC\/Old/);
    assert.match(rows[2],/Move Case<\/strong>.*Kept/);
    assert.ok(rows.every(row=>row.includes('Retired')));
  }
});

test('Sort shows the requested folder once and suppresses individual changes',()=>{
  for(const op of ['resort','Sort Test Cases']){
    const html=render({operation:op,action_items:[{kind:'Folder',item:'BMC/Network'}],
      changes:[{item:'RF-01-001',before:{position:1},after:{position:0}}]},new Map());
    assert.match(html,/Sort<\/strong> · .*BMC\/Network/);
    assert.doesNotMatch(html,/RF-01-001|position/);
  }
});
