const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../static/workbench.js'),'utf8');
const code=source.slice(source.indexOf('let planDrag=null,repositoryDrag=null;'),source.indexOf("document.addEventListener('dragend',()=>{planDrag=null;repositoryDrag=null;clearPlanDrop(true);clearRepositoryDrop(true);});")+"document.addEventListener('dragend',()=>{planDrag=null;repositoryDrag=null;clearPlanDrop(true);clearRepositoryDrop(true);});".length);
function setup(){
 const listeners={},nodes=[];
 const plan={id:'p',locked:false,folders:[{id:'f',parent_id:null},{id:'child',parent_id:'f'},{id:'g',parent_id:null}],testcases:[{id:'a',folder_id:'f'},{id:'b',folder_id:'f'}]};
 const state={repositoryFolders:[{id:'root',is_root:true,parent_id:null},{id:'f',parent_id:'root'},{id:'child',parent_id:'f'},{id:'g',parent_id:'root'}],repository:[{id:'a',folder_id:'f'},{id:'b',folder_id:'f'}]};
 const c=vm.createContext({document:{addEventListener:(name,fn)=>listeners[name]=fn},$$:()=>nodes,state,context:()=>({plan})});vm.runInContext(code,c);
 function node(dataset){const n={dataset,getBoundingClientRect:()=>({top:100,height:40}),removeAttribute(name){delete this.dataset[name.replace(/^data-/, '').replace(/-([a-z])/g,(_,x)=>x.toUpperCase())];},contains:()=>false};nodes.push(n);return n;}
 function fire(type,n,y=120,source=false){const e={target:{closest:sel=>sel==='.import-source-pane'?(source?{}:null):n},clientY:y,dataTransfer:{},preventDefault(){this.prevented=true;}};e.done=listeners[type](e);return e;}
 return {c,plan,state,node,fire,listeners};
}
test('dragenter accepts folders and shows inside frame; dragend removes all frames',()=>{
 const x=setup(),n=x.node({folderNode:'g'});vm.runInContext("repositoryDrag={kind:'case',id:'a'}",x.c);
 const event=x.fire('dragenter',n);assert.equal(event.prevented,true);assert.equal(n.dataset.drop,'inside');
 x.listeners.dragend();assert.equal(n.dataset.drop,undefined);
});
test('case upper/lower halves represent before/after; self is rejected',()=>{
 const x=setup(),n=x.node({repositoryId:'b'});vm.runInContext("repositoryDrag={kind:'case',id:'a'}",x.c);
 x.fire('dragover',n,105);assert.equal(n.dataset.drop,'before');x.fire('dragover',n,135);assert.equal(n.dataset.drop,'after');
 const self=x.node({repositoryId:'a'});assert.equal(x.fire('dragover',self).prevented,undefined);assert.equal(n.dataset.drop,undefined);
});
test('folder cycles are rejected and mixed selections can be placed beside a Case',()=>{
 const x=setup(),n=x.node({folderNode:'child'});vm.runInContext("repositoryDrag={kind:'folder',id:'f'}",x.c);
 assert.equal(x.fire('dragenter',n).prevented,undefined);
 vm.runInContext("repositoryDrag={kind:'batch',folder_ids:['g'],case_ids:['a']}",x.c);
 const target=x.node({repositoryId:'b'});
 assert.equal(x.fire('dragover',target,105).prevented,true);
 assert.equal(target.dataset.drop,'before');
});
for(const plan of [false,true]){
 test((plan?'Plan':'Repository')+' resolves drop zones by target type for both source types',()=>{
  const x=setup(),folder=x.node(plan?{planFolder:'f'}:{folderNode:'f'}),tc=x.node(plan?{planCase:'b'}:{repositoryId:'b'});
  for(const [kind,id] of [['folder','g'],['case','a']]){
   vm.runInContext((plan?'planDrag':'repositoryDrag')+'='+JSON.stringify({kind,id,planId:'p'}),x.c);
   for(const [target,y,mode] of [[folder,105,'before'],[folder,120,'inside'],[folder,135,'after'],[tc,105,'before'],[tc,135,'after']]){
    assert.equal(x.fire('dragover',target,y).prevented,true);
    assert.equal(target.dataset.drop,mode);
   }
  }
 });
}
test('Plan insertion frame, root target, execution lock and read-only source',()=>{
 const x=setup(),n=x.node({planCase:'b'});vm.runInContext("planDrag={kind:'case',id:'a',planId:'p'}",x.c);
 x.fire('dragenter',n,105);assert.equal(n.dataset.drop,'before');
 assert.equal(x.fire('dragover',n,105,true).prevented,undefined);assert.equal(n.dataset.drop,undefined);
 const root=x.node({planFolder:''});assert.equal(x.fire('dragenter',root).prevented,true);assert.equal(root.dataset.drop,'inside');
 x.plan.locked=true;assert.equal(x.fire('dragover',n).prevented,undefined);
});
function startMove(x,kind){
 const ids={folder_ids:kind==='case'?[]:['g'],case_ids:kind==='folder'?[]:['a']};
 const drag={kind,planId:'p',...(kind==='batch'?ids:{id:kind==='case'?'a':'g'})};
 const requests=[],selection=new Set(['a','folder:g']);
 Object.assign(x.c,{
  planRows:()=>[{dataset:{planCase:'a'}},{dataset:{planFolder:'g'}}],
  planSelection:()=>selection,
  api:async(url,method,data)=>requests.push({url,method,data:JSON.parse(JSON.stringify(data))}),
  saveFolderExpansions(){},refresh(){},toast(message,error){assert.ok(!error,message);}
 });
 vm.runInContext('planDrag='+JSON.stringify(drag),x.c);
 return {requests,selection,ids};
}
async function checkMove(kind,dataset,y,folder_id,placement){
 const x=setup(),target=x.node(dataset),{requests,selection,ids}=startMove(x,kind);
 x.fire('dragover',target,y);
 assert.equal(target.dataset.drop,placement?.insertion||'inside');
 await x.fire('drop',target,y).done;
 const data={folder_id,...ids,...placement};
 if(kind==='batch'&&placement)data.item_order=['a','folder:g'];
 const expected=placement||kind==='batch'?{url:'/api/plans/p/items/move',method:'POST',data}:
  kind==='case'?{url:'/api/plans/p/testcases/move',method:'POST',data:{folder_id,testcase_ids:['a']}}:
  {url:'/api/folders/g',method:'PATCH',data:{parent_id:folder_id}};
 assert.deepEqual(requests,[expected]);
 if(kind==='batch')assert.equal(selection.size,0);
}
for(const kind of ['case','folder','batch']){
 test('Plan '+kind+' moves use folder edges and center; the root only accepts inside',async()=>{
  for(const [y,insertion] of [[105,'before'],[135,'after']]){
   await checkMove(kind,{planFolder:'child'},y,'f',{relative_to:'child',anchor_kind:'folder',insertion});
   await checkMove(kind,{planFolder:''},y,null);
  }
  await checkMove(kind,{planFolder:'child'},120,'child');
 });
}
test('Plan folder and mixed selection moves use both Case edges',async()=>{
 for(const kind of ['folder','batch']){
  for(const [y,insertion] of [[105,'before'],[135,'after']])
   await checkMove(kind,{planCase:'b'},y,'f',{relative_to:'b',anchor_kind:'case',insertion});
 }
});
for(const query of ['','child']){
 test('Plan center drops expand only the active collapse set, search = '+JSON.stringify(query),async()=>{
  for(const [y,open] of [[105,false],[120,true],[135,false]]){
   const x=setup(),target=x.node({planFolder:'child'});
   const {requests}=startMove(x,'case');
   Object.assign(x.state,{planSearch:query,planCollapsed:new Set(['child','f']),planSearchCollapse:{ids:new Set(['child'])}});
   let saved=0;
   x.c.saveFolderExpansions=()=>saved++;
   await x.fire('drop',target,y).done;
   assert.equal(requests.length,1);
   assert.equal(x.state.planSearchCollapse.ids.has('child'),!(query&&open));
   assert.equal(x.state.planCollapsed.has('child'),!(!query&&open));
   assert.ok(x.state.planCollapsed.has('f'));
   assert.equal(saved,!query&&open?1:0);
  }
 });
}
for(const [position,y] of [['before',105],['after',135],['inside',120]]){
 test('Plan folder drop '+position+' preserves or reveals the target as appropriate',async()=>{
  const x=setup(),target=x.node({planFolder:'f'});
  x.state.planCollapsed=new Set(['f','child']);
  let request;
  Object.assign(x.c,{api:async(url,method,data)=>{request=data;},saveFolderExpansions(){},refresh(){},toast(){}});
  vm.runInContext("planDrag={kind:'folder',id:'g',planId:'p'}",x.c);
  await x.fire('drop',target,y).done;
  assert.equal(request.insertion||'inside',position);
  assert.equal(x.state.planCollapsed.has('f'),position!=='inside');
  assert.ok(x.state.planCollapsed.has('child'));
 });
}
