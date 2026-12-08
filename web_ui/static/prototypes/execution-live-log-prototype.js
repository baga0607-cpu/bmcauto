// Standalone fixture. All selection, timing, evidence and run state live in this tab.
const $=selector=>document.querySelector(selector);
const samples=[
 ['Version Discovery Endpoint','/redfish','v1 points to /redfish/v1/','PASS',8],
 ['Service Root Endpoint','/redfish/v1/','ServiceRoot exposes its resource links','PASS',12],
 ['OData Service Document Endpoint','/redfish/v1/odata','Entity sets listed in value[]','PASS',6],
 ['Metadata Document Endpoint','/redfish/v1/$metadata','Entity container present','PASS',9],
 ['Redfish Protocol Version','/redfish/v1/','RedfishVersion matches expected 1.20.0','PASS',11],
 ['Service Root URI Alias','/redfish/v1','Alias resolves to the service root','PASS',5],
 ['Version Discovery URI Alias','/redfish/','Version discovery alias resolves','PASS',4],
 ['OpenAPI Document Endpoint','/redfish/v1/openapi.yaml','Optional document not advertised','C-PASS',13],
 ['Resource URI Uniqueness','/redfish/v1/Systems','Member identifiers are unique','PASS',24],
 ['URI Character and Encoding Rules','/redfish/v1/Systems','URI characters checked','PASS',8],
 ['URI Fragment References','/redfish/v1/JsonSchemas','One fragment could not be resolved','FAIL',16],
 ['Relative URI References','/redfish/v1/','Relative links resolve against the service root','NR',0],
 ['Local Schema File Endpoint','/redfish/v1/JsonSchemas','Local schema location returned','NR',0]
];
const cases=samples.map(([name,path,check,result,seconds],i)=>({
 id:'RF-01-'+String(i+1).padStart(3,'0'), name,path,check,result,seconds,automation:i===4?'semi':'auto',log:[]
}));
const selected=new Set([0,1,4]);
let inspected=4,anchor=4,current=null,queue=[],clock=null,started=0,step=0,expanded=true;
const format=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');
function scriptFor(c){
 const optional=c.id==='RF-01-008',failed=c.id==='RF-01-011';
 return [['CASE',c.id+'  '+c.name],['INFO','Route: Redfish HTTPS'],['STEP','Read resource'],['SEND','GET '+c.path],
  ['RECV',optional?'404 Not Found':'200 OK'],['STEP','Evaluate checkpoint'],[failed||optional?'WARN':'CHECK',c.check],
  ['RESULT',failed?'FAIL':optional?'C-PASS':'PASS']];
}
function entry(tag,message,time){return {tag,message,time};}
for(const c of cases){
 if(c.result!=='NR')c.log=scriptFor(c).map(([tag,msg],i)=>entry(tag,msg,'09:'+String(10+cases.indexOf(c)).padStart(2,'0')+':'+String(i).padStart(2,'0')));
}
const visible=()=>cases.map((c,i)=>i).filter(i=>$('#filter').value==='all'||cases[i].automation===$('#filter').value);
const preview=()=>current??inspected;
const title=c=>c.id+' '+c.name;
function draw(){
 const i=preview(),c=cases[i],live=current!==null;
 $('#folder').innerHTML=(expanded?'▾':'▸')+' <svg aria-hidden="true"><use href="../action-icons.svg#planFolder"/></svg> BMC <span class="count">(13)</span>';
 $('#folder').setAttribute('aria-expanded',String(expanded));
 const rows=$('#rows');
 rows.hidden=!expanded;
 // Keep row nodes stable while new log entries arrive, including keyboard focus.
 for(const [n,item] of cases.entries()){
  let row=rows.children[n];
  if(!row){
   row=document.createElement('button');row.type='button';row.className='row';row.dataset.index=n;
   row.innerHTML='<span class="name"><span class="auto" aria-hidden="true"></span><span class="id"></span><span class="caption"></span></span><span class="clock"></span><span class="pill"></span>';
   row.querySelector('.auto').textContent=item.automation==='semi'?'◐':'⚙';
   row.querySelector('.id').textContent=item.id;row.querySelector('.caption').textContent=item.name;row.title=title(item);
   rows.append(row);
  }
  row.style.display=visible().includes(n)?'':'none';
  row.setAttribute('aria-pressed',String(selected.has(n)));row.classList.toggle('current',n===current);
  row.querySelector('.clock').textContent=item.result==='NR'?'--:--:--':format(item.seconds);
  const badge=row.querySelector('.pill');badge.textContent=item.result;badge.className='pill '+item.result.toLowerCase();
 }
 $('#total').textContent=format(cases.reduce((sum,item)=>sum+item.seconds,0));
 $('#run').textContent=live?'■ Stop':'▶ Run';$('#run').classList.toggle('stop',live);
 $('#run').disabled=!live&&!visible().some(n=>selected.has(n));
 $('#clear').disabled=live||!selected.size;$('#params').disabled=live||c?.automation!=='semi';
 $('#report').disabled=!c;$('#export').disabled=!c?.log.length;
 $('.log').classList.toggle('live',live);$('#caseTitle').textContent=c?title(c):'Select a case';$('#liveLabel').textContent=live?' · Live':'';
 $('#summary').textContent=selected.size+' selected'+(live?' · '+(queue.length+1)+' remaining':'');
 const out=$('#output'),oldTop=out.scrollTop;
 out.replaceChildren();
 if(!c?.log.length){const note=document.createElement('p');note.className='empty';note.textContent=c?'No test log available.':'Select a case to view its log.';out.append(note);}
 for(const line of c?.log||[]){
  const el=document.createElement('div');el.className='entry';
  const tone=line.tag==='WARN'||(line.tag==='RESULT'&&line.message!=='PASS')?'warn':['CHECK','RESULT'].includes(line.tag)?'ok':'';
  for(const [type,cls,value] of [['time','',line.time],['span','tag '+tone,line.tag],['span','message',line.message]]){
   const span=document.createElement(type);span.className=cls;span.textContent=value;el.append(span);
  }
  out.append(el);
 }
 out.scrollTop=live?out.scrollHeight:oldTop;
}
function pick(i,event){
 if(current!==null)return;
 const shown=visible();
 if(event.shiftKey&&shown.includes(anchor)){
  if(!event.ctrlKey&&!event.metaKey)selected.clear();
  const ends=[shown.indexOf(i),shown.indexOf(anchor)].sort((a,b)=>a-b);
  shown.slice(ends[0],ends[1]+1).forEach(n=>selected.add(n));
 }else{
  if(event.ctrlKey||event.metaKey){if(selected.has(i))selected.delete(i);else selected.add(i);}
  else{selected.clear();selected.add(i);}
  anchor=i;
 }
 inspected=selected.has(i)?i:shown.find(n=>selected.has(n))??null;
 $('#output').scrollTop=0;draw();
}
$('#rows').onclick=event=>{const row=event.target.closest('.row');if(row)pick(Number(row.dataset.index),event);};
$('#folder').onclick=()=>{expanded=!expanded;draw();};
$('#filter').onchange=()=>{if(current===null&&!visible().includes(inspected))inspected=visible().find(i=>selected.has(i))??null;draw();};
$('#clear').onclick=()=>{selected.clear();inspected=null;draw();};
function finish(){
 clearInterval(clock);clock=null;queue=[];current=null;
 if(!visible().includes(inspected)||!selected.has(inspected))inspected=visible().find(n=>selected.has(n))??null;
 draw();
}
function appendLine(tag,msg){cases[current].log.push(entry(tag,msg,new Date().toLocaleTimeString('en-GB',{hour12:false})));}
function next(){
 if(!queue.length){finish();return;}
 current=queue.shift();const c=cases[current];c.log=[];c.result='Running';c.seconds=0;started=Date.now();step=1;
 appendLine(...scriptFor(c)[0]);draw();
 if(expanded&&visible().includes(current))$('#rows').children[current].scrollIntoView({block:'nearest'});
}
function tick(){
 const c=cases[current],lines=scriptFor(c);
 c.seconds=Math.floor((Date.now()-started)/1000);
 appendLine(...lines[step++]);
 if(step===lines.length){c.result=lines.at(-1)[1];next();}else draw();
}
$('#run').onclick=()=>{
 if(current!==null){cases[current].result='Block';appendLine('WARN','Batch stopped by operator');finish();return;}
 queue=visible().filter(n=>selected.has(n));if(!queue.length)return;next();clock=setInterval(tick,900);
};
$('#theme').onclick=()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';$('#theme').textContent=dark?'Light theme':'Dark theme';};
function details(kind){
 const c=cases[preview()];$('#dialogTitle').textContent=kind;
 $('#detail').textContent=title(c)+'\n\n'+(kind==='Parameters'?'Expected RedfishVersion   1.20.0':c.result+'   '+format(c.seconds)+'\n'+(c.log.at(-1)?.message||'No evidence available.'));
 $('dialog').showModal();
}
$('#params').onclick=()=>details('Parameters');$('#report').onclick=()=>details('Report preview');
$('#export').onclick=()=>{
 const c=cases[preview()],blob=new Blob([c.log.map(l=>l.time+'  '+l.tag+'  '+l.message).join('\n')+'\n'],{type:'text/plain'});
 const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=c.id+'-demo.log';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
draw();
