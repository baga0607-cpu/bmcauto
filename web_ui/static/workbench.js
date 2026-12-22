'use strict';
(() => {
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0 M15.5 15.5l4.5 4.5',replace:'M3 8h16l-4-4m6 12H5l4 4',history:'M3 11a9 9 0 1 1 2 7M3 4v7h7 M12 7v5l4 2',edit:'M4 16l12-12 4 4L8 20H4z',settings:'M4 7h16M4 17h16M8 4v6M16 14v6',sort:'M4 4v16m-3-3 3 3 3-3M10 5h4M10 11h7M10 17h10',folderPlus:'M3 7h7l2 2h9v11H3z M3 7V4h7l2 3 M12 12v6 M9 15h6',eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',plus:'M12 5v14M5 12h14',folder:'M3 7h7l2 2h9v11H3z M3 7V4h7l2 3',plan:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',task:'M8 4h12v17H4V4h4 M8 2h8v4H8z M8 11l2 2 5-5',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',menu:'M4 6h16M4 12h16M4 18h16',sun:'M12 3v2M12 19v2M3 12h2M19 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'};
const sharedIcons = new Set(["checkAll","clearSelection","confirm","chevron","close","planFolder"]);
icons.activityList='M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1';
const icon = name => sharedIcons.has(name) ? `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="/action-icons.svg#${name}"/></svg>` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name] || icons.plan}"/></svg>`;
const state = {projects:[], repository:[], route:[], tab:'cases', panel:null, caseId:null, definition:null, dirty:false, scope:new Set(), activeTask:null, generation:0};
TaskInfoDrawer.configure({api, projects:()=>state.projects, planTreeChildren, planCaseLabel, planFolderLabel, folderDisclosureHit, scopeToolsMarkup, updateScopeTools, updateFolderCheck, folderTriangle:()=>caseFolderTriangle, toast, updated:async()=>{
  const scrolls = ['#workspace','.managed-tasks-wrap','.gantt-scroll'].map(selector => {
    const node = document.querySelector(selector);
    return {selector, top:node?.scrollTop || 0, left:node?.scrollLeft || 0};
  });
  await refresh();
  for (const position of scrolls) {
    const node = document.querySelector(position.selector);
    if (node) {node.scrollTop = position.top;node.scrollLeft = position.left;}
  }
}});
let confirmationPending=false;
let notificationTimer, previousHash = location.hash || '#/dashboard';
const path = (p, plan, task) => `#/project/${encodeURIComponent(p.id)}${plan ? '/plan/'+encodeURIComponent(plan.id) : ''}${task ? '/task/'+encodeURIComponent(task.id) : ''}`;
const button = (label, action, kind='', extra='') => `<button type="button" class="${kind}" data-action="${action}" ${extra}>${label}</button>`;
const parameterButton = (action,id='') => button((action==='execution-parameters'||action==='plan-case-parameters'?icon('tune'):'')+'Parameters',action,'case-parameters',
  'aria-haspopup="dialog" '+(id?'data-id="'+escape(id)+'"':'hidden'));
const status = value => `<span class="status ${escape(String(value).toLowerCase())}">${escape(value === 'TBD' ? 'Not run / pending' : value)}</span>`;
const automation = value => {
 const label=({automatic:'Fully automatic — runs without operator intervention',semi_automatic:'Semi-automatic — parameters or operator answers required',manual:'Fully manual — workflow not yet defined'})[value]||'Unclassified';
 const shape=value==='automatic'?'<path d="M9 3h6l.5 3 2.5 1.5 2.8-1 3 5.2-2.3 2v2.6l2.3 2-3 5.2-2.8-1-2.5 1.5-.5 3H9l-.5-3L6 22.5l-2.8 1-3-5.2 2.3-2v-2.6l-2.3-2 3-5.2 2.8 1L8.5 6z" transform="translate(2 0) scale(.83)"/><circle class="automation-hub" cx="12" cy="12" r="3"/>':value==='semi_automatic'?'<path d="M14.7 6.3a5.5 5.5 0 0 0-7 7L2.8 18.2a2.1 2.1 0 0 0 3 3l4.9-4.9a5.5 5.5 0 0 0 7-7l-3.5 3.5-3-3z"/>':value==='manual'?'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>':'<circle cx="12" cy="12" r="9"/><path class="automation-question" d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01"/>';
 return `<span class="automation-tag" role="img" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg></span>`;
};
const latestSourceDate = c => c.source_modified_at || c.source_created_at;
const sourceSearchText = c => [c.tc_name || c.name, ...[c.source_created_at,c.source_modified_at].filter(Boolean).flatMap(v=>[v,TaipeiTime.format(v)])].join(' ');
const repositorySearchText = (c,names=[]) => [sourceSearchText(c),c.id,...names].join(' ');
const sourceDateLabel = c => '<span class="timestamp" data-no-translate title="'+escape('Created: '+TaipeiTime.format(c.source_created_at)+' / Modified: '+TaipeiTime.format(c.source_modified_at))+'">'+escape(TaipeiTime.format(latestSourceDate(c)))+'</span>';
function toast(message, error=false) {
 clearTimeout(notificationTimer);
 $('#toast-popup')?.remove();
 const notices=document.createElement('div');
 notices.id='toast-popup';
 notices.setAttribute('popover','manual');
 const modal=document.activeElement?.closest('dialog:modal')||$$('dialog:modal').at(-1);
 (modal||document.body).append(notices);
 // A newly shown popover sits above modal dialogs in the browser top layer.
 notices.innerHTML=`<div class="toast ${error?'error':''}" role="${error?'alert':'status'}">${escape(message)}</div>`;
 notices.showPopover();
 notificationTimer=setTimeout(()=>notices.remove(),error?12000:5000);
}
let safetySession='';
async function api(url, method='GET', data, signal) {
  const headers=data ? {'Content-Type':'application/json'} : {};
  if(safetySession && (/^\/api\/tasks\/[^/]+\/execution\/safety$/.test(url)||url==='/api/operator/logout')){
    headers['X-BMCAgent-Session']=safetySession;
  }
  const response = await fetch(url, {method,signal,headers,body:data ? JSON.stringify(data) : undefined});
  if(response.headers.get('X-BMCAgent-Execution')==='managed')state.serverExecution=true;
  const result = await response.json().catch(()=>({error:'The service returned an unreadable response.'}));
  if (!response.ok) { const error=new Error(result.error || `Request failed (${response.status}).`); error.status=response.status;error.details=result; throw error; }
  return result;
}
function context() {
  const project = state.projects.find(p=>p.id===state.route[1]);
  if(state.route[0]==='execution'||project&&state.route[2]==='execution'){const view=executionView(),task=view.task?.id===view.active?view.task:null,owner=state.projects.find(p=>p.plans.some(plan=>plan.id===task?.plan_id));return {project:owner||project,task,plan:owner?.plans.find(p=>p.id===task?.plan_id)};}
  const planId=['plans','test-plans'].includes(state.route[2])?activePlanFor(project):state.route[3];
  const plan=project?.plans.find(p=>p.id===planId);
  const task = plan?.tasks.find(t=>t.id===state.route[5]);
  return {project,plan,task};
}
function taskFormContext(){
  const current=context();
  if(state.route[0]!=='tasks'||state.route[1]!=='info')return current;
  for(const project of state.projects)for(const plan of project.plans){
    const task=plan.tasks.find(t=>t.id===state.route[2]);if(task)return {project,plan,task};
  }
  return current;
}
function heading(title, description, actions='') { return `<div class="page-heading"><div><h1>${escape(title)}</h1><p>${escape(description)}</p></div><div class="actions">${actions}</div></div>`; }
function empty(title, description, action='') { return `<div class="empty"><h2>${escape(title)}</h2><p>${escape(description)}</p>${action}</div>`; }
function nameForm(type, current='') { if(type==='new-project')return projectCreateForm(); return `<form id="name-form" class="inline-form" data-type="${type}"><h2>${type.startsWith('rename')?'Rename':'Create'} ${escape(type.split('-').at(-1))}</h2><label class="field"><span>Name</span><input name="name" required maxlength="100" value="${escape(current)}" autocomplete="off"></label><div class="form-actions"><button class="primary">${type.startsWith('rename')?'Save name':'Create'}</button>${button('Cancel','close-panel')}</div></form>`; }
function projectCreateForm(){
 const mode=state.projectCreateMode;
 if(!mode)return `<section class="inline-form"><h2>New Project</h2><p>Choose how to create your Project.</p><div class="project-create-options"><button type="button" data-action="project-create-mode" data-mode="auto"><strong>Automatic creation</strong><span>Import a requirements workbook to create the Project and SKU specifications.</span></button><button type="button" data-action="project-create-mode" data-mode="manual"><strong>Manual creation</strong><span>Enter a Project name, then edit its information in the workspace.</span></button></div><div class="form-actions">${button('Cancel','close-panel')}</div></section>`;
 const automatic=mode==='auto';
 return `<form id="project-create-form" class="inline-form" data-mode="${mode}"><h2>${automatic?'Automatic creation':'Manual creation'}</h2>${automatic?'<label class="field"><span>Requirements document</span><input id="project-document" type="file" accept=".xlsx" required></label><p class="help">Import a requirements workbook to create the Project and SKU specifications.</p><div id="project-import-preview" aria-live="polite"></div>':'<p>Enter a Project name, then edit its information in the workspace.</p>'}${automatic?'':`<label class="field"><span>Name</span><input name="name" required maxlength="100" autocomplete="off"></label>`}<div class="form-actions"><button type="submit" class="primary" ${automatic?'disabled':''}>${automatic?'Create Projects':'Create and edit'}</button>${button('Back','project-create-back')}${button('Cancel','close-panel')}</div></form>`;
}
function breadcrumbs() { return ''; }
function tabs(items, selected) { return `<div class="tabs" role="tablist" aria-label="Workspace sections">${items.map(([id,label])=>button(label,'tab','',`role="tab" aria-selected="${id===selected}" data-tab="${id}"`)).join('')}</div>`; }
function projectEntryRoute() {
  const saved=localStorage.getItem('bmc-last-project');
  const project=state.projects.find(p=>p.id===saved);
  if(!project)return '#/dashboard';
  const base=path(project),savedRoute=localStorage.getItem('bmc-last-project-route');
  if([base,...['info','plans','execution','test-plans','reports','bugs'].map(section=>base+'/'+section)].includes(savedRoute))return savedRoute;
  if(project.plans.some(plan=>path(project,plan)===savedRoute))return savedRoute;
  // A removed Plan should return to the surviving Project's Plan list.
  return savedRoute?.startsWith(base+'/plan/')?base+'/plans':base;
}
function projectPicker(selected,forPlan=false) {
  const options=state.projects.map(p=>button(
    forPlan?`<span>${escape(p.name)}</span>`:escape(p.name),'choose-project','',
    `data-project-id="${escape(p.id)}" data-project-name="${escape(p.name.toLowerCase())}" data-no-translate role="option" aria-selected="${p.id===selected.id}"${forPlan?' tabindex="-1"':''}`
  )).join('');
  return `<div class="project-heading-picker"><label for="project-search">Project</label><div class="project-picker"><input id="project-search" type="text" role="combobox" aria-expanded="false" aria-controls="project-options" aria-autocomplete="list" value="${escape(selected.name)}" data-selected-name="${escape(selected.name)}" placeholder="Search Projects" aria-label="Search Projects" autocomplete="off"><div class="project-picker-menu" hidden><div id="project-options" class="project-options" role="listbox">${options}</div><p id="project-search-empty" class="help" hidden>No matching Projects</p></div></div></div>`;
}
function drawTree() {
  const {project,plan,task}=context();
  if(project){
    localStorage.setItem('bmc-last-project',project.id);
    if(!task)localStorage.setItem('bmc-last-project-route',plan&&!['plans','test-plans'].includes(state.route[2])?path(project,plan):path(project)+'/'+(state.route[2]||'info'));
  }
  const selected=project||state.projects.find(p=>p.id===localStorage.getItem('bmc-last-project'))||state.projects[0];
  const section=state.route[2]==='execution'?'execution':task?'execution':plan||state.route[2]==='test-plans'?'plans':state.route[2]||'info';
  const navigationIcons={"Dashboard":"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z","Schedule":"M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h3 M14 17h3","Task":"M8 4h12v17H4V4h4 M8 2h8v4H8z M8 12l2 2 5-5","Project":"M3 7h7l2 2h9v11H3z M3 7V4h7l2 3 M7 13h4 M7 16h8","Plan":"M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5","Execution":"M6 3v18l14-9z","Report":"M4 3h16v18H4z M8 17v-4 M12 17V9 M16 17v-7","Bug List":"M8 8h8v8a4 4 0 0 1-8 0z M9 8V5h6v3 M4 10h4 M16 10h4 M3 15h5 M16 15h5 M5 21l4-3 M19 21l-4-3","Repository":"M2 8l10-5 10 5v13H2z M6 21V10h12v11 M6 14h12 M6 17.5h12"};
  const navLink=(href,label,current=false)=>`<a href="${href}" aria-label="${escape(label)}" title="${escape(label)}" ${current?'aria-current="page"':''}><span class="sidebar-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${navigationIcons[label]}"/></svg></span><span class="sidebar-label">${label}</span></a>`;
  const projectLinks=selected?[
    ['info','Project'],['plans','Plan'],['execution','Execution'],['reports','Report'],['bugs','Bug List']
  ].map(([id,label])=>navLink(
    id==='execution'?'#/execution':path(selected)+'/'+id,label,
    id==='execution'?state.route[0]==='execution'||section==='execution':Boolean(project&&section===id)
  )).join(''):'<p class="help">Create a Project to get started.</p>';
  $('#navigation-content').innerHTML=`<nav class="sidebar-navigation" aria-label="Workspace navigation">${navLink('#/dashboard','Dashboard',state.route[0]==='dashboard')}${navLink('#/tasks','Schedule',state.route[0]==='tasks'&&['schedule','my-schedule'].includes(state.managerTab))}${navLink('#/tasks/list','Task',state.route[0]==='tasks'&&['list','my-task','info'].includes(state.managerTab))}${projectLinks}${navLink('#/repository','Repository',state.route[0]==='repository')}</nav>`;
  if(state.serverExecution){
    const gear=document.createElement('button');
    gear.className='notification-options';gear.setAttribute('aria-label','Notification settings');
    gear.title='Notification settings';gear.innerHTML=icon('gear')+'<span class="sidebar-label">Notifications</span>';
    gear.onclick=notificationSettings;$('#navigation-content').append(gear);renderAttention();
  }
}
function openProjectPicker() {
  const input=$('#project-search');if(!input)return;
  input.setAttribute('aria-expanded','true');$('.project-picker-menu').hidden=false;
}
function closeProjectPicker() {
  const input=$('#project-search');if(!input)return;
  input.value=input.dataset.selectedName;input.setAttribute('aria-expanded','false');
  $('.project-picker-menu').hidden=true;
  $$('[data-project-name]').forEach(option=>option.hidden=false);$('#project-search-empty').hidden=true;
}
function bindPlanPickers(header){
  if(!header)return;
  // Text inputs match :focus-visible even on a mouse click. Restore the ring on first key use.
  const search=header.querySelector('#project-search');
  search.addEventListener('pointerdown',()=>search.classList.add('pointer-focus'));
  for(const type of ['keydown','blur'])search.addEventListener(type,()=>search.classList.remove('pointer-focus'));
  // Only truncated labels need a full-name tooltip.
  header.addEventListener('pointerover',event=>{
    const label=event.target.closest('[data-project-name],#plan-picker option')?.querySelector('span');
    if(!label)return;
    if(label.scrollWidth>label.clientWidth)label.title=label.textContent;
    else label.removeAttribute('title');
  });
}
// Pointer position controls the rail; navigation clicks retain its current state.
const sidebar=$('#navigator'),brand=sidebar.querySelector('.brand');
function setSidebarOpen(open){
 sidebar.classList.toggle('sidebar-open',open);
 brand.setAttribute('aria-expanded',String(open));
}
function collapseSidebar(){
 setSidebarOpen(false);
 if(sidebar.contains(document.activeElement))$('#workspace').focus({preventScroll:true});
}
brand.addEventListener('click',()=>setSidebarOpen(!sidebar.classList.contains('sidebar-open')));
$('#navigation-content').addEventListener('pointerenter',()=>setSidebarOpen(true));
sidebar.addEventListener('pointerleave',()=>{
 if(!sidebar.querySelector(':focus-visible'))collapseSidebar();
});
sidebar.addEventListener('focusin',event=>{
 if(event.target!==brand)setSidebarOpen(true);
});
sidebar.addEventListener('focusout',event=>{
 if(!sidebar.matches(':hover')&&!sidebar.contains(event.relatedTarget))setSidebarOpen(false);
});
sidebar.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();collapseSidebar();}});
document.addEventListener('focusin',event=>{if(event.target.id==='project-search'){openProjectPicker();event.target.select();}});
document.addEventListener('click',event=>{if(event.target.id==='project-search')openProjectPicker();else if(!event.target.closest('.project-picker'))closeProjectPicker();});
document.addEventListener('focusout',event=>{if(event.target.closest('.project-picker')&&!event.relatedTarget?.closest('.project-picker'))closeProjectPicker();});
document.addEventListener('keydown',event=>{
  const picker=event.target.closest('.project-picker');if(!picker)return;
  const options=$$('[data-project-name]').filter(option=>!option.hidden);
  if(event.key==='Escape'){event.preventDefault();$('#project-search').focus();closeProjectPicker();}
  else if(['ArrowDown','ArrowUp'].includes(event.key)){
    event.preventDefault();openProjectPicker();
    if(!options.length)return;
    const current=options.indexOf(document.activeElement),down=event.key==='ArrowDown';
    const next=current<0?(down?0:options.length-1):(current+(down?1:-1)+options.length)%options.length;
    options[next].focus();
  }
  else if(event.key==='Enter'&&event.target.id==='project-search'){event.preventDefault();options[0]?.click();}
});
function sizeGlobalNavigation() {
  const nav=$('.global-nav'),link=nav?.querySelector('a');if(!link)return;
  const style=getComputedStyle(link),measure=document.createElement('canvas').getContext('2d');
  measure.font=`600 ${style.fontSize} ${style.fontFamily}`;
  const labels=['Projects','Tasks','Repository'];
  const width=Math.ceil(Math.max(...labels.map(label=>measure.measureText(label).width))+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight))+2;
  nav.style.setProperty('--global-entry-width',width+'px');
}
function sizeProjectNavigation() {
  const nav=$('.project-sections'),item=nav?.querySelector('a');
  if(!item)return;
  const style=getComputedStyle(item),measure=document.createElement('canvas').getContext('2d');
  // Reserve the selected font weight for every entry, in both languages.
  measure.font=`600 ${style.fontSize} ${style.fontFamily}`;
  const labels=['Project information','Test Plan','Test Report','Bug List'];
  const width=Math.ceil(Math.max(...labels.map(label=>measure.measureText(label).width))+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight))+2;
  nav.style.setProperty('--project-entry-width',width+'px');
}
async function projectSectionPage(project) {
  if(!state.route[2]||state.route[2]==='info'){
    if(state.projectInformation?.project_id!==project.id)state.projectInformation=await api(`/api/projects/${project.id}/information`);
    if(state.editCreatedProject===project.id){state.editCreatedProject=null;state.infoEditing=true;state.infoOriginal=structuredClone(state.projectInformation);}
    return ProjectInformationUI.render(state.projectInformation,state.infoEditing,state.infoCollapsed,state.infoSection||'spec');
  }
  const title={info:'Project information',reports:'Test Report',bugs:'Bug List'}[state.route[2]||'info'];
  return breadcrumbs()+heading(title,project.name)+empty('To be designed','This section will be designed in a later phase.');
}
async function refresh(render=true) { const result=await api('/api/projects'); state.projects=result.projects; drawTree(); if(render) await draw(); }
function matrixStatus(value) {
  if(value===null)return '<span class="help" title="Not in Task scope">—</span>';
  const style={PASS:'passed','C-PASS':'c-pass',FAIL:'failed',Block:'blocked',Error:'error',NR:'tbd',Running:'running'}[value];
  return `<span class="status ${style}">${value}</span>`;
}
function normalizedPlanName(value){return value.trim().replace(/\s+/gu,'_');}
function sizePlanColumns() {
  const table=$('.plan-overview'),cell=table?.querySelector('thead th:nth-child(2)');
  if(!cell)return;
  const style=getComputedStyle(cell),canvas=document.createElement('canvas'),measure=canvas.getContext('2d');
  measure.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const labels=['Total Cases','Completion','PASS','C-PASS','FAIL','Block','Error','Not Run','Task'];
  const width=Math.ceil(Math.max(...labels.map(label=>measure.measureText(label).width))+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight))+2;
  table.style.setProperty('--summary-column-width',width+'px');
  const create=$('.plan-list-footer button');
  if(create){
    const buttonStyle=getComputedStyle(create);
    measure.font=`${buttonStyle.fontWeight} ${buttonStyle.fontSize} ${buttonStyle.fontFamily}`;
    const buttonWidth=Math.ceil(measure.measureText('Create').width+parseFloat(buttonStyle.paddingLeft)+parseFloat(buttonStyle.paddingRight)+parseFloat(buttonStyle.borderLeftWidth)+parseFloat(buttonStyle.borderRightWidth))+2;
    create.style.width=buttonWidth+'px';
  }

}
function planList(project, readOnly=false) {
  const rows=project.plans.map(plan=>{
    const summary=PlanMatrix.summarize(plan),expanded=state.expandedPlans?.has(plan.id),matrixId='matrix-'+plan.id;
    const matrix=`<div class="table-wrap plan-matrix" id="${escape(matrixId)}"><table aria-label="${escape(plan.name)} Matrix"><thead><tr><th scope="col">Case</th>${plan.tasks.map(task=>`<th scope="col"><a href="${path(project,plan,task)}">${escape(task.name)}</a></th>`).join('')}<th scope="col">Final</th></tr></thead><tbody>${summary.rows.map(row=>`<tr><th scope="row">${escape(row.name)}</th>${row.cells.map(cell=>`<td>${matrixStatus(cell)}</td>`).join('')}<td>${matrixStatus(row.final)}</td></tr>`).join('')||`<tr><td colspan="${plan.tasks.length+2}">No Test Cases</td></tr>`}</tbody></table></div>`;
    return `<tr><td><a href="${path(project,plan)}">${escape(plan.name)}</a></td><td>${summary.total}</td><td>${summary.completed}/${summary.total}</td><td>${summary.counts.PASS}</td><td>${summary.counts['C-PASS']}</td><td>${summary.counts.FAIL}</td><td>${summary.counts.Block}</td><td>${summary.counts.Error}</td><td>${summary.counts.NR}</td><td>${button(String(plan.tasks.length),'toggle-plan-matrix','small-button matrix-toggle',`data-id="${escape(plan.id)}" aria-label="${escape(plan.name)} Task Matrix" aria-expanded="${Boolean(expanded)}" aria-controls="${escape(matrixId)}"`)}</td></tr><tr ${expanded?'':'hidden'} class="matrix-row"><td colspan="10">${matrix}</td></tr>`;
  }).join('');
  return `<div class="table-wrap plan-overview"><table><thead><tr><th>Plan</th><th>Total Cases</th><th>Completion</th><th>PASS</th><th>C-PASS</th><th>FAIL</th><th>Block</th><th>Error</th><th>Not Run</th><th data-no-translate>Task</th></tr></thead><tbody>${rows}${!rows?'<tr><td colspan="10">No Test Plans</td></tr>':''}</tbody></table></div>${readOnly?'':`<div class="plan-list-footer"><a href="${path(project)}/plans">Open Plans</a></div>`}`;
}
// Keep old Plan deep links and saved IDs. A SKU without a Plan has its own selection key.
function planChoices(project){
 const skus=project.skus||[],choices=[];
 for(const sku of skus){
   const plans=project.plans.filter(p=>p.sku_id===sku.id);
   if(!plans.length)choices.push({key:'sku:'+sku.id,sku,label:sku.name});
   for(const plan of plans)choices.push({key:plan.id,sku,plan,label:plans.length===1?sku.name:sku.name+' · '+plan.name+' (conflict)'});
 }
 for(const plan of project.plans){
   if(!skus.some(s=>s.id===plan.sku_id))choices.push({key:plan.id,plan,label:'Unassigned · '+plan.name});
 }
 return choices;
}
function selectPlanFor(project,id){
 state.activePlanTabs??={};state.activePlanTabs[project.id]=id;
 try{if(id)localStorage.setItem('bmc-plan-active-v1:'+project.id,id);else localStorage.removeItem('bmc-plan-active-v1:'+project.id);}
 catch{toast('Unable to save the selected SKU. Check browser storage settings.',true);}
}
function activePlanFor(project){
 if(!project)return null;
 state.activePlanTabs??={};
 if(!Object.prototype.hasOwnProperty.call(state.activePlanTabs,project.id)){
   let saved=null;try{saved=localStorage.getItem('bmc-plan-active-v1:'+project.id);}catch{}
   state.activePlanTabs[project.id]=saved;
 }
 const choices=planChoices(project),saved=state.activePlanTabs[project.id];
 const choice=choices.find(c=>c.key===saved)||choices.find(c=>c.sku&&'sku:'+c.sku.id===saved)
   ||choices.find(c=>c.plan)||choices[0];
 if(saved!==(choice?.key||null))selectPlanFor(project,choice?.key||null);
 return choice?.plan?.id||null;
}
// Keep each workspace's split across redraws and page switches, until reload.
const previewWidths=new Map();
const defaultPreviewWidth=58;
function casePreviewLayout(layoutClass,panelId,left,preview){
 const width=previewWidths.get(panelId)??defaultPreviewWidth;
 return `<div class="repository-layout ${layoutClass}" style="--preview-ratio:${width/100}">
   ${left}
   <div class="repository-resizer" role="separator" tabindex="0" aria-label="Resize details panel"
     aria-orientation="vertical" aria-controls="${panelId}" aria-valuemin="25" aria-valuemax="70" aria-valuenow="${Math.round(width)}"></div>
   <section id="${panelId}" aria-label="Test Case preview">${preview}</section>
 </div>`;
}
function caseSearch(id,value){
 return `<label class="plan-tree-search"><span class="sr-only">Find Test Case</span>${icon('search')}<input id="${id}" type="search" placeholder="Search by case ID or name" value="${escape(value||'')}"></label>`;
}
function commandGroup(name,items){
 return `<div class="plan-command-group" role="group" aria-label="${escape(name)}"><strong>${escape(name)}</strong>${items.join('')}</div>`;
}
function caseCommandBar(id,groups){
 return `<details id="${id}" class="plan-manage case-command-bar"><summary>${icon('menu')}Toolbar${caseFolderTriangle}</summary><div class="plan-commands">${groups.join('')}</div></details>`;
}
function previewCommands(action,panel){
 return [['Show Python Code','code'],['Show Test Step','step']].map(([name,mode])=>
   button(name,action,'',`data-preview-mode="${mode}" aria-controls="${panel}" aria-pressed="false" disabled`));
}
Object.assign(icons,{
 planImport:'M7 9H3v12h18V9h-4 M12 3v13 M8 12l4 4 4-4',
 logExport:'M7 9H3v12h18V9h-4 M12 16V3 M8 7l4-4 4 4',
 folderRename:'M9 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2M12 17.5l7-7 3 3-7 7-4 1z',
 caseCopy:'M10 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v2',
 checkVersion:'M12 21a9 9 0 1 1 8.5-12M21 3v6h-6M8 12l3 3 5-5',
 caseUpdate:'M3 11A9 9 0 0 1 19 6.5l2 2M21 3v6h-6M21 13a9 9 0 0 1-16 4.5l-2-2M3 21v-6h6'
});
function planCommandBar(){
 const dialog='aria-haspopup="dialog"';
 const command=(glyph,label,action,extra=dialog,style='')=>button(icon(glyph)+'<span>'+label+'</span>',action,style,extra);
 const commands=[
   command('folderPlus','New Folder','new-plan-folder'),
   command('folderRename','Rename','rename-plan-folder',dialog+' aria-label="Rename Folder"'),
   command('sort','Sort','resort-plan-folder',''),
   command('caseCopy','Copy Case','duplicate-case-config',dialog+' data-configure-case disabled'),
   command('checkVersion','Check Version','plan-case-versions',dialog+' aria-label="Check Case Version"'),
   command('history','Case History','plan-case-history',dialog+' disabled'),
   command('trash','Delete','plan-selection-delete',dialog+' disabled','danger')
 ];
 return `<div id="plan-command-bar" class="repository-page-controls actions plan-tools">
    <div class="plan-search-line">${caseSearch('plan-search',planListViewState().planSearch)}
    ${command('planImport','Import Case','choose-import-source',dialog+' disabled','direct-import')}</div>
    <div class="plan-actions" role="group" aria-label="Plan commands">${commands.join('')}</div>
 </div>`;
}
// Measure the unwrapped labels, including the live Delete count, before hiding any.
function fitPlanCommands(bar){
 const row=bar.querySelector('.plan-actions');
 row.classList.remove('icons-only');
 const compact=row.lastElementChild.getBoundingClientRect().right>row.getBoundingClientRect().right+0.1;
 row.classList.toggle('icons-only',compact);
 for(const command of row.children){
   if(compact)command.title=command.getAttribute('aria-label')||command.textContent;
   else command.removeAttribute('title');
 }
 const importer=bar.querySelector('.direct-import');
 if(importer.querySelector('span').offsetWidth<=1)importer.title=importer.textContent;
 else importer.removeAttribute('title');
}
// Both rows share a width. The search row's height is independent of the labels.
const planCommandResize=new ResizeObserver(entries=>{
 for(const {target} of entries)if(target.isConnected)fitPlanCommands(target.parentElement);
});
function bindCaseCommandBar(bar){
  if(!bar)return;
  const trigger=bar.querySelector('summary');
  let timer;
  function open(){clearTimeout(timer);bar.open=true;}
  function scheduleClose(){
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(!bar.matches(':hover')&&!bar.querySelector(':focus-visible'))bar.open=false;
    },220);
  }
  trigger.addEventListener('pointermove',event=>{if(event.pointerType!=='touch'&&!bar.open)open();});
  bar.addEventListener('pointerleave',scheduleClose);
  trigger.addEventListener('focus',()=>{if(caseToolbarTabbing)open();});
  bar.addEventListener('focusout',scheduleClose);
  trigger.addEventListener('click',event=>{event.preventDefault();open();});
  bar.addEventListener('keydown',event=>{
    if(event.key==='Escape'){trigger.focus();bar.open=false;event.preventDefault();}
  });
  bar.addEventListener('click',event=>{
    if(event.target.closest('button[data-action]')){trigger.focus({preventScroll:true});bar.open=false;}
  });
}
let caseToolbarTabbing=false;
document.addEventListener('keydown',event=>{
  if(event.key!=='Tab')return;
  caseToolbarTabbing=true;
  setTimeout(()=>{caseToolbarTabbing=false;},0);
},true);
async function planEditorList(project,plan){
 const choices=planChoices(project);
 const selected=choices.find(c=>c.key===(plan?.id||state.activePlanTabs?.[project.id]));
 const options=choices.map(c=>`<option value="${escape(c.key)}" ${c===selected?'selected':''} data-no-translate><span>${escape(c.label)}</span></option>`).join('');
 const edit=button(icon('edit'),'edit-plan','plan-name-edit','aria-label="Edit Plan" title="Edit Plan" aria-haspopup="dialog" '+(plan?.locked?'disabled':''));
 const create=selected?.sku?button(icon('plus')+'Create Plan','new-plan','plan-new','aria-haspopup="dialog" data-sku-id="'+escape(selected.sku.id)+'"'):'';
 const history=button(icon('history')+'<span>Plan Activity Log</span>','plan-history','plan-activity','aria-label="Plan Activity Log" aria-haspopup="dialog"');
 const controls=`<header class="plan-workspace-head">
   <h1>Plan</h1>${projectPicker(project,true)}
   <div class="plan-current"><select id="plan-picker" aria-label="SKU" ${choices.length?'':'disabled'}>
     <button type="button"><selectedcontent data-no-translate></selectedcontent></button>
     ${options||'<option>No SKUs</option>'}</select></div>
   ${plan?`<div class="plan-identity"><strong data-no-translate title="${escape(plan.name)}">${escape(plan.name)}</strong>${edit}</div>${history}`:create}
 </header>`;
 const body=plan?await planPage(project,plan):selected?.sku?
   empty('No Test Plan','Use Create Plan to start a test plan for '+selected.sku.name+'.'):
   empty('No SKUs yet','Add a SKU in Project Spec before creating a Plan.',`<a href="${path(project)}/info">Open Project Spec</a>`);
 return controls+'<section class="plan-inline-editor" aria-label="Plan workspace">'+body+'</section>';
}
function reportPage(project){
  state.reportExpanded??=new Set();state.reportMatrices??=new Set();
  if(state.reportSelection?.projectId!==project.id)state.reportSelection={projectId:project.id,plans:new Set(),tasks:new Set()};
  const choice=state.reportSelection,selecting=Boolean(state.reportSelecting),busy=Boolean(state.reportBusy);
  const selected=choice.plans.size+choice.tasks.size;
  const check=(kind,plan,task=null)=>{
    if(!selecting)return '';
    const checked=kind==='plan'?choice.plans.has(plan.id):choice.plans.has(plan.id)||choice.tasks.has(task.id);
    const disabled=busy||(kind==='plan'?plan.locked:task.execution_active||choice.plans.has(plan.id));
    return `<input type="checkbox" data-report-select="${kind}" data-plan-id="${escape(plan.id)}" ${task?`data-task-id="${escape(task.id)}"`:''} aria-label="${escape((task?.name||plan.name)+' '+(task?'Task Report':'Final Report'))}" ${checked?'checked':''} ${disabled?'disabled':''}>`;
  };
  const numbers=(summary,count)=>`<td>${summary.total}</td><td>${summary.completed}/${summary.total}</td><td>${summary.counts.PASS}</td><td>${summary.counts['C-PASS']}</td><td>${summary.counts.FAIL}</td><td>${summary.counts.Block}</td><td>${summary.counts.Error}</td><td>${summary.counts.NR}</td><td>${count}</td>`;
  const rows=project.plans.map(plan=>{
    const expanded=state.reportExpanded.has(plan.id),summary=PlanMatrix.summarize(plan),children='report-plan-'+plan.id;
    const matrix=state.reportMatrices.has(plan.id)?`<tr class="report-matrix-row"><td colspan="10"><div class="table-wrap plan-matrix"><table><thead><tr><th>Case</th>${plan.tasks.map(t=>`<th><a href="${TaskManagement.infoLink(t)}">${escape(t.name)}</a></th>`).join('')}<th>Final</th></tr></thead><tbody>${summary.rows.map(row=>`<tr><th scope="row">${escape(row.name)}</th>${row.cells.map(cell=>`<td>${matrixStatus(cell)}</td>`).join('')}<td>${matrixStatus(row.final)}</td></tr>`).join('')||`<tr><td colspan="${plan.tasks.length+2}">No Test Cases</td></tr>`}</tbody></table></div></td></tr>`:'';
    const taskRows=plan.tasks.map(task=>{
      const ids=new Set(task.testcases.map(c=>c.id)),taskSummary=PlanMatrix.summarize({...plan,testcases:plan.testcases.filter(c=>ids.has(c.id)),tasks:[task]});
      return `<tr class="report-task-row"><td><div class="report-task-label">${check('task',plan,task)}<a href="${TaskManagement.infoLink(task)}" data-no-translate>${escape(task.name)}</a></div></td>${numbers(taskSummary,'—')}</tr>`;
    }).join('')||'<tr><td colspan="10" class="help">No Tasks yet</td></tr>';
    return `<tbody><tr class="report-plan-row"><td><div class="report-plan-label">${check('plan',plan)}<button type="button" class="report-plan-toggle" data-action="report-plan-toggle" data-id="${escape(plan.id)}" aria-expanded="${expanded}" aria-controls="${escape(children)}" ${busy?'disabled':''}><span class="report-chevron ${expanded?'is-open':''}">${icon('chevron')}</span><span data-no-translate>${escape(plan.name)}</span></button></div></td>${numbers(summary,button(String(plan.tasks.length),'report-matrix','small-button',`data-id="${escape(plan.id)}" aria-label="${escape(plan.name)} Task Matrix" aria-expanded="${state.reportMatrices.has(plan.id)}" ${busy?'disabled':''}`))}</tr></tbody><tbody id="${escape(children)}" ${expanded?'':'hidden'}>${taskRows}${matrix}</tbody>`;
  }).join('');
  return `<section class="report-workspace" aria-label="Report"><div class="toolbar"><div class="actions">${button(selecting?'Cancel selection':'Select Report','report-select','',busy?'disabled':'')}${selecting?button(busy?'Generating report…':'Generate Report','report-generate','primary',!selected||busy?'disabled':''):''}</div>${selecting?'<span class="help">Select Plans or Tasks, then arrange formal and reference reports.</span>':''}</div><div class="table-wrap plan-overview report-overview"><table><thead><tr><th>Plan / Task</th><th>Total Cases</th><th>Completion</th><th>PASS</th><th>C-PASS</th><th>FAIL</th><th>Block</th><th>Error</th><th>Not Run</th><th>Task</th></tr></thead>${rows||'<tbody><tr><td colspan="10">No Test Plans</td></tr></tbody>'}</table></div></section>`;
}
function bindReportSelection(){
  const choice=state.reportSelection;if(!choice)return;
  const {project}=context();
  for(const input of $$('[data-report-select="plan"]')){
    const plan=project?.plans.find(p=>p.id===input.dataset.planId);
    input.indeterminate=!choice.plans.has(input.dataset.planId)&&Boolean(plan?.tasks.some(t=>choice.tasks.has(t.id)));
  }
}
function openReportComposer(project){
  const choice=state.reportSelection;if(!choice)return;
  const items=[];
  for(const plan of project.plans){
    if(choice.plans.has(plan.id))items.push({kind:'plan',id:plan.id,name:plan.name,detail:'All Tasks'});
    else for(const task of plan.tasks)if(choice.tasks.has(task.id))items.push({kind:'task',id:task.id,name:task.name,detail:plan.name});
  }
  if(!items.length)return;
  state.reportDraft={projectId:project.id,report:items,reference:[]};state.reportError='';
  renderReportComposer();$('#report-compose-dialog').showModal();
}
function renderReportComposer(focusKey=null){
  const draft=state.reportDraft;if(!draft)return;
  const busy=Boolean(state.reportBusy);
  for(const area of ['report','reference']){
    const list=$('#'+area+'-area');
    list.innerHTML=draft[area].map((item,index)=>{
      const key=item.kind+':'+item.id;
      const control=(label,action,disabled,content=label,kind='small-button')=>'<button type="button" class="'+kind+'" data-report-move="'+action+'" title="'+label+'" aria-label="'+label+'" '+(busy||disabled?'disabled':'')+'>'+content+'</button>';
      return '<li class="report-compose-item" draggable="'+!busy+'" data-report-item="'+escape(key)+'" data-area="'+area+'"><span class="report-drag-handle" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg></span><span class="report-compose-name"><strong data-no-translate>'+escape(item.name)+'</strong><span class="help" '+(item.kind==='task'?'data-no-translate':'')+'>'+escape(item.detail)+'</span></span><div class="report-item-controls">'+control('Move Up','up',index===0,icon('chevron'),'small-button icon-button report-order-up')+control('Move Down','down',index===draft[area].length-1,icon('chevron'),'small-button icon-button report-order-down')+control(area==='report'?'Reference':'Report','area',false)+'</div></li>';
    }).join('')||'<li class="report-area-empty">Drag reports here</li>';
    list.setAttribute('aria-busy',String(busy));
  }
  $('#report-compose-generate').disabled=busy||!draft.report.length;
  $('#report-compose-cancel').disabled=busy;
  $('#report-compose-error').textContent=state.reportError||(!draft.report.length?'Keep at least one report in Report Area.':'');
  $('#report-compose-status').textContent=busy?'Generating report…':'';
  if(focusKey){const row=$$('[data-report-item]').find(e=>e.dataset.reportItem===focusKey);row?.querySelector('[data-report-move=area]')?.focus();}
}
function moveReportItem(key,area,index){
  const draft=state.reportDraft;if(!draft||state.reportBusy)return;
  let item;
  for(const source of ['report','reference']){
    const from=draft[source].findIndex(i=>i.kind+':'+i.id===key);
    if(from>=0){[item]=draft[source].splice(from,1);if(source===area&&from<index)index--;break;}
  }
  if(!item)return;
  draft[area].splice(Math.max(0,Math.min(index,draft[area].length)),0,item);
  state.reportError='';renderReportComposer(key);
}
async function generateReportSelection(){
  const draft=state.reportDraft;if(!draft?.report.length||state.reportBusy)return;
  const entries=area=>draft[area].map(({kind,id})=>({kind,id}));
  const payload={report_area:entries('report'),reference_area:entries('reference')};
  const downloadButton=$('#report-compose-generate');
  downloadButton.setAttribute('aria-busy','true');state.reportBusy=true;state.reportError='';renderReportComposer();await draw();
  try{
    const response=await fetch('/api/projects/'+encodeURIComponent(draft.projectId)+'/reports?format=html',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.error||'Report generation failed.');}
    const blob=await response.blob(),disposition=response.headers.get('Content-Disposition')||'';
    const encoded=disposition.match(/filename\*=UTF-8''([^;]+)/i),plain=disposition.match(/filename="?([^";]+)/i);
    const filename=encoded?decodeURIComponent(encoded[1]):plain?plain[1]:'BMC_HTML_Report.zip';
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('HTML package downloaded. Extract the ZIP, then open BMC_Report.html.');
  }catch(error){state.reportError=error.message;}finally{downloadButton.removeAttribute('aria-busy');state.reportBusy=false;renderReportComposer();await draw();}
}
function projectImportResultPanel(){
 const projects=state.projectImportResult;
 return projects?.length?`<section class="notice info" aria-label="Projects created"><div class="toolbar"><h2>Projects created</h2>${repoIcon('Close','dismiss-import-result','close')}</div><ul>${projects.map(p=>`<li><a href="${path(p)}/info" data-no-translate>${escape(p.name)}</a></li>`).join('')}</ul></section>`:'';
}
function projectPage(project) {
  if(project)return planList(project);
  const controls=button('New Project','new-project','primary');
  return `<div class="page-heading"><h1>Dashboard</h1><div class="actions">${controls}</div></div>`+projectImportResultPanel()+
    (state.panel?.includes('project')||state.panel?.includes('plan')?nameForm(state.panel):'')+
    (state.projects.length?`<div class="table-wrap"><table><thead><tr><th>Project</th><th>Plans</th><th>Tasks</th></tr></thead><tbody>${state.projects.map(item=>`<tr><td><a href="${path(item)}">${escape(item.name)}</a></td><td>${item.plans.length}</td><td>${item.plans.reduce((n,p)=>n+p.tasks.length,0)+(item.planning_task_count||0)}</td></tr>`).join('')}</tbody></table></div>`:empty('Create your first Project','Start with a Project, then create a Test Plan and load standard Test Cases.',button('New Project','new-project','primary')));
}
function tasksTable(project, plan, report=false) { return plan.tasks.length?`<div class="table-wrap"><table><thead><tr><th>Task</th><th>Scope</th><th>Current results</th><th>${report?'Report':'Action'}</th></tr></thead><tbody>${plan.tasks.map(task=>`<tr><td><a href="${path(project,plan,task)}">${escape(task.name)}</a>${task.execution_active?'<p class="help">Execution active</p>':''}</td><td>${task.testcases.length} Test Cases</td><td>${task.counts.Passed} passed · ${task.counts['C-PASS']||0} C-PASS · ${task.counts.Failed} failed${task.testcases.some(c=>c.needs_retest)?'<p class="help">Rerun needed</p>':''}</td><td>${report?button('Generate report','report','small-button',`data-id="${escape(task.id)}" ${task.execution_active?'disabled':''}`):`<a href="${path(project,plan,task)}">Open Task</a>`}</td></tr>`).join('')}</tbody></table></div>`:empty('No Tasks yet','When the Plan is ready, create a Task and choose its Test Cases.',report?'':button('New Task','new-task','primary',plan.locked?'disabled':'')); }
function listSelectionItems(type){
 const plan=context().plan,source=state.importSource;
 if(type==='plan')return [...(plan?.folders||[]).map(f=>({kind:'folder',id:f.id})),...(plan?.testcases||[]).map(c=>({kind:'case',id:c.id}))];
 if(type==='repository')return [...state.repositoryFolders.filter(f=>!f.is_root).map(f=>({kind:'folder',id:f.id})),...state.repository.map(c=>({kind:'case',id:c.id}))];
 return [...(source?.folders||[]).filter(f=>!f.is_root).map(f=>({kind:'folder',id:f.id})),...(source?.cases||[]).map(c=>({kind:'case',id:c.id}))];
}
function itemIsSelected(type,item){
 if(type==='plan')return planSelection().has(item.kind+':'+item.id);
 if(type==='repository')return state.repositorySelection?.has(item.kind+':'+item.id)||false;
 return state.importSelection?.has(item.kind+':'+item.id)||false;
}
function setItemSelection(type,item,selected){
 let set,key=item.kind+':'+item.id;
 if(type==='plan')set=planSelection();
 else if(type==='repository')set=state.repositorySelection??=new Set();
 else set=state.importSelection??=new Set();
 selected?set.add(key):set.delete(key);
}
function selectionTree(type){
 const plan=context().plan,source=state.importSource;
 return type==='plan'?{folders:plan?.folders||[],cases:plan?.testcases||[]}:type==='repository'?{folders:state.repositoryFolders,cases:state.repository}:{folders:source?.folders||[],cases:source?.cases||[]};
}
function changeItemSelection(type,item,selected){
 if(item.kind!=='folder'){setItemSelection(type,item,selected);return;}
 const tree=selectionTree(type),covered=new Set([item.id]);let changed=true;
 while(changed){changed=false;for(const folder of tree.folders)if(covered.has(folder.parent_id)&&!covered.has(folder.id)){covered.add(folder.id);changed=true;}}
 for(const folder of tree.folders)if(covered.has(folder.id)&&!folder.is_root)setItemSelection(type,{kind:'folder',id:folder.id},selected);
 for(const c of tree.cases)if(covered.has(c.folder_id))setItemSelection(type,{kind:'case',id:c.id},selected);
}
function normalizeFolderSelection(type){
 const tree=selectionTree(type),states=new Map(),visiting=new Set();
 function visit(folder){
   if(states.has(folder.id))return states.get(folder.id);
   if(visiting.has(folder.id))return {checked:false,mixed:false,any:false};visiting.add(folder.id);
   const children=tree.folders.filter(f=>f.parent_id===folder.id).map(visit);
   const ownCases=tree.cases.filter(c=>c.folder_id===folder.id).map(c=>itemIsSelected(type,{kind:'case',id:c.id}));
   const count=children.length+ownCases.length;
   const checked=count?children.every(c=>c.checked)&&ownCases.every(Boolean):!folder.is_root&&itemIsSelected(type,{kind:'folder',id:folder.id});
   const any=children.some(c=>c.any)||ownCases.some(Boolean)||(!count&&checked),state={checked,mixed:any&&!checked,any};
   if(!folder.is_root)setItemSelection(type,{kind:'folder',id:folder.id},checked);
   states.set(folder.id,state);visiting.delete(folder.id);return state;
 }
 for(const folder of tree.folders)visit(folder);
 return states;
}
function listSelectAll(type){return '<input type="checkbox" class="case-select-all" data-list-select-all="'+type+'" aria-label="Select all folders and Test Cases" title="Select all folders and Test Cases">';}
function syncCaseSelections(){
 const folderStates={};for(const type of new Set($$('[data-list-select-all]').map(el=>el.dataset.listSelectAll)))folderStates[type]=normalizeFolderSelection(type);
 for(const header of $$('[data-list-select-all]')){
   const type=header.dataset.listSelectAll,items=listSelectionItems(type),count=items.filter(item=>itemIsSelected(type,item)).length;
   header.checked=items.length>0&&count===items.length;header.indeterminate=count>0&&count<items.length;header.disabled=!items.length;header.setAttribute('aria-checked',header.indeterminate?'mixed':String(header.checked));
 }
 const update=(input,type,kind,id)=>{
   const state=kind==='folder'?folderStates[type]?.get(id):null;
   input.checked=state?state.checked:itemIsSelected(type,{kind,id});input.indeterminate=state?.mixed||false;input.setAttribute('aria-checked',input.indeterminate?'mixed':String(input.checked));
 };
 if($('#plan-case-list'))refreshPlanSelection();
 for(const input of $$('.repository-batch-check'))update(input,'repository',input.dataset.kind,input.dataset.id);
 refreshImportSelection();
 for(const input of $$('[data-selection-root]')){
   const type=input.dataset.selectionRoot,items=listSelectionItems(type),count=items.filter(item=>itemIsSelected(type,item)).length;
   input.checked=items.length>0&&count===items.length;input.indeterminate=count>0&&count<items.length;input.setAttribute('aria-checked',input.indeterminate?'mixed':String(input.checked));
 }
 if(document.body.classList.contains('repository-page')){
   refreshRepoSelection();
 }
}
function folderExpansionScope(type){
 return type==='plan'?'plan:'+context().plan.id:type==='repository'?'repository':'import:'+(state.importSource.type==='plan'?'plan:'+state.importSource.planId:'repository');
}
function savedFolderCollapse(scope,folders){
 state.folderCollapseCache??={};
 if(!state.folderCollapseCache[scope]){
   let saved=[];try{saved=JSON.parse(localStorage.getItem('bmc-folder-collapse-v1:'+scope)||'[]');}catch{}
   state.folderCollapseCache[scope]=new Set(Array.isArray(saved)?saved.filter(id=>typeof id==='string'):[]);
 }
 const collapsed=state.folderCollapseCache[scope];
 const hasPlanRoot=scope.startsWith('plan:')||scope.startsWith('import:plan:')||scope.startsWith('execution:');
 for(const id of collapsed)if(!(id===''&&hasPlanRoot)&&!folders.some(folder=>folder.id===id))collapsed.delete(id);
 return collapsed;
}
function saveFolderExpansions(){
 try{for(const [scope,collapsed] of Object.entries(state.folderCollapseCache||{}))localStorage.setItem('bmc-folder-collapse-v1:'+scope,JSON.stringify([...collapsed]));}
 catch{toast('Unable to save folder expansion state. Check browser storage settings.',true);}
}
function expandParentFolders(parent,plan=null){
 const folders=plan?plan.folders:state.repositoryFolders;
 const collapsed=plan?state.planCollapsed:state.repositoryCollapsed;
 while(parent){
  collapsed?.delete(parent);
  parent=folders.find(item=>item.id===parent)?.parent_id;
 }
 if(plan)collapsed?.delete('');
 saveFolderExpansions();
}
function selectCreatedFolder(folder,plan=null){
 expandParentFolders(folder.parent_id,plan);
 const key='folder:'+folder.id;
 if(plan){
  state.planSearch='';
  state.planFolder=folder.id;
  state.planStepFocus=null;
  const selection=planSelection();
  selection.clear();selection.add(key);
  planSelectionState().anchor=key;
 }else{
  state.repoSearch='';
  state.repositoryFolder=folder.id;
  state.repositorySelection=new Set([key]);
  state.repoAnchor=key;
  state.repositoryPreviewId=null;
 }
}
function revealCreatedRow(id,attribute){
 const row=document.querySelector(`#repository-table tr[${attribute}="${CSS.escape(id)}"]`);
 row?.focus({preventScroll:true});
 row?.scrollIntoView({block:'nearest'});
}
function planSelectionState(){
 const id=context().plan?.id;
 state.planSelections??={};
 return state.planSelections[id]??={items:new Set(),anchor:null};
}
function planSelection(){return planSelectionState().items;}
function planSelectionData(){const folder_ids=[],case_ids=[];for(const item of planSelection()){if(item==='folder:')continue;const at=item.indexOf(':'),kind=item.slice(0,at),id=item.slice(at+1);(kind==='folder'?folder_ids:case_ids).push(id);}return {folder_ids,case_ids};}
function planRows(){
 return Array.from(document.querySelectorAll('#plan-case-list tr[data-plan-case],#plan-case-list tr[data-plan-folder]'));
}
function planRowKey(row){
 return row.dataset.planCase?'case:'+row.dataset.planCase:'folder:'+row.dataset.planFolder;
}
function planMethodRows(methods){
 const rows=[],counts=new Map();
 function checkpoint(number,description){
   let n=(counts.get(number)||0)+1,suffix='';
   counts.set(number,n);
   while(n){n--;suffix=String.fromCharCode(65+n%26)+suffix;n=Math.floor(n/26);}
   rows.push([`Step ${number} | Checkpoint ${suffix}`,description,true]);
 }
 for(const [index,item] of (Array.isArray(methods)?methods:[]).entries()){
   if(!item||typeof item!=='object')continue;
   const type=item.method_type||item.type;
   if(type==='Record')continue;
   const number=String(item.step_number??(/^S(\d+)$/.exec(item.step_id)?.[1])??index+1);
   const text=item.step??Object.entries(item).find(([key])=>/^step_\d+$/.test(key))?.[1]??'';
   if(type==='Checkpoint'){checkpoint(number,text);continue;}
   rows.push([`Step ${number} | Action`,item.criteria==null?text:text+'\nCriteria: '+item.criteria,false]);
   for(const check of Object.values(item.checkpoints||{}))checkpoint(number,check?.expected??check);
 }
 return rows;
}
const emptyCasePreviewTitle='Select a Test Case';
function syncPreviewCommands(bar,mode,available){
 for(const control of $$('[data-preview-mode]',bar)){
   control.disabled=!available;
   control.setAttribute('aria-pressed',String(available&&control.dataset.previewMode===mode));
 }
}
async function refreshPlanSteps(plan,selected){
 const panel=$('#plan-step-preview');
 if(!panel)return;
 const visible=planRows().filter(row=>row.hasAttribute('data-plan-case'));
 const target=visible.find(row=>row.dataset.planCase===state.planStepFocus)
   ||visible.find(row=>selected.has(planRowKey(row)))||(selected.size?undefined:visible[0]);
 const tc=plan.testcases.find(c=>c.id===target?.dataset.planCase);
 const id=tc?.id||'';
 for(const row of visible)row.classList.toggle('case-preview-current',row===target);
 const mode=state.planPreviewMode||'step';
 const historyButton=$('#plan-command-bar [data-action="plan-case-history"]');
 for(const control of document.querySelectorAll('#plan-command-bar [data-configure-case], #plan-step-preview [data-configure-case]')){
   control.disabled=plan.locked||tc?.script_kind!=='single';
   control.dataset.id=id;
 }
 historyButton.disabled=!tc?.repository_id;
 historyButton.dataset.id=tc?.repository_id||'';
 panel.querySelector('.plan-preview-modes').hidden=!tc;
 syncPreviewCommands(panel,mode,tc?.script_kind==='single');
 if(panel.dataset.caseId===id&&panel.dataset.mode===mode)return;
 panel.dataset.mode=mode;
 panel.dataset.caseId=id;
 const name=tc?.base_name||tc?.tc_name||emptyCasePreviewTitle;
 const match=/^([A-Za-z]+(?:-\d+)+)\s+(.+)$/.exec(name);
 panel.querySelector('.plan-case-code').textContent=match?.[1]||'';
 panel.querySelector('h2').textContent=match?.[2]||name;
 const note=panel.querySelector('.plan-case-note');
 note.textContent=tc?.case_note?'_'+tc.case_note:'';
 note.parentElement.hidden=!tc;
 const info=panel.querySelector('.plan-case-info');
 info.hidden=!tc;
 const showInfo=(modified,feature)=>{
   historyButton.dataset.through=modified||'';
   info.querySelector('time').textContent=TaipeiTime.format(modified);
   const featureId=info.querySelector('[data-feature-id]');
   featureId.textContent=String(feature??'').trim();
   featureId.hidden=!featureId.textContent;
   featureId.title=featureId.textContent;
 };
 showInfo(tc?.source_modified_at,tc?.feature_id);
 const parameters=panel.querySelector('.case-parameters');
 parameters.hidden=!(tc?.parameter_count>0&&tc.script_kind==='single');
 parameters.dataset.id=id;

 const body=panel.querySelector('.plan-step-scroll');
 const message=text=>{body.textContent=text;};
 panel.querySelector('.plan-step-scroll').scrollTop=0;
 if(!tc){body.replaceChildren();return;}
 if(tc.script_kind!=='single'){message('No case.py definition available.');return;}
 message(mode==='code'?'Loading code…':'Loading steps…');
 try{
   const definition=await api('/api/plans/'+encodeURIComponent(plan.id)+'/testcases/'+encodeURIComponent(id)+'/definition');
   if(!panel.isConnected||panel.dataset.caseId!==id||panel.dataset.mode!==mode)return;
   const meta=definition.metadata;
   showInfo(meta.modified_at??definition.source_modified_at,meta.feature_id??meta.Feature_ID??tc.feature_id);
   if(mode==='code'){
     const pre=document.createElement('pre');
     pre.textContent=definition.source;
     body.replaceChildren(pre);
     return;
   }
   body.innerHTML=caseStepsMarkup(meta.test_method);
 }catch(error){if(panel.isConnected&&panel.dataset.caseId===id&&panel.dataset.mode===mode)message(error.message);}
}
document.addEventListener('click',event=>{
 const menu=document.querySelector('.plan-manage[open]');
 if(menu&&!menu.contains(event.target))menu.open=false;
},true);
function selectionMatchesList(query,rows,selected,rowKey){
 if(!rows.length)return false;
 if(!query?.trim())return true;
 return rows.filter(row=>!row.hidden&&selected.has(rowKey(row))).length===selected.size;
}
function clearSelectionForSearch(event){
 const field=event.currentTarget;
 field.dataset.searchStarted='true';
 if(field.id==='import-source-search'){
   return;
 }else if(field.id==='repository-search'){
   state.repositorySelection?.clear();
   state.repoAnchor=null;
   state.repositoryFolder=null;
   state.repositoryPreviewId=null;
 }else{
   const selection=planSelectionState();
   selection.items.clear();
   selection.anchor=null;
   if(!state.importSource){state.planStepFocus=null;state.planFolder=null;}
 }
 // The input handler redraws the filtered list and updates its controls.
 if(event.type!=='input')syncCaseSelections();
}
function canDeletePlanSelection(rows=planRows()){
 const selected=planSelection();
 return selected.size>0&&!selected.has('folder:')&&selectionMatchesList(planListViewState().planSearch,rows,selected,planRowKey);
}
// Repository replacement and highlighting include the selected folder's subtree.
function folderSelectionContents(selected,folders,cases){
 const branches=new Set([...selected].filter(key=>key.startsWith('folder:')).map(key=>key.slice(7)));
 const included=new Set();
 if(!branches.size)return included;
 const children=new Map();
 for(const folder of folders){
   const parent=folder.parent_id??'';
   if(!children.has(parent))children.set(parent,[]);
   children.get(parent).push(folder.id);
 }
 for(const parent of branches){
   for(const id of children.get(parent)||[]){
     branches.add(id);
     included.add('folder:'+id);
   }
 }
 for(const c of cases)if(branches.has(c.folder_id??''))included.add('case:'+c.id);
 return included;
}
function highlightTreeSelection(rows,rowKey,selected,included){
 for(const row of rows){
   const key=rowKey(row),active=selected.has(key)||Boolean(included?.has(key));
   row.classList.toggle('repo-selected',active);
   row.setAttribute('aria-selected',String(active));
   row.querySelector('.repository-folder-name')?.setAttribute('aria-pressed',String(active));
 }
}
function refreshPlanSelection(){
 const plan=context().plan;
 if(!plan)return;
 const selected=planSelection(),rows=planRows();
 highlightTreeSelection(rows,planRowKey,selected);
 const {folder_ids,case_ids}=planSelectionData();
 const search=$('#plan-search');
 const searchingWithoutSelection=!selected.size&&(search?.dataset.searchStarted==='true'||Boolean(search?.value));
 $('#plan-case-list').classList.toggle('plan-multiselect',selected.size>1);
 refreshPlanSteps(plan,selected);
 const folder=folder_ids[0]||'',oneFolder=selected.size===1&&folder_ids.length===1;
 const parent=folder||plan.testcases.find(c=>c.id===case_ids[0])?.folder_id||'';
 const actions={
   'new-plan-folder':[selected.size>1,parent],
   'choose-import-source':[!(oneFolder||selected.size===1&&selected.has('folder:')),folder],
   'rename-plan-folder':[!oneFolder,folder],
   'resort-plan-folder':[selected.size>1||case_ids.length>0,folder],
   'plan-selection-delete':[state.importBusy||!canDeletePlanSelection(rows),'']
 };
 for(const control of $$('#plan-command-bar [data-action]')){
   const setting=actions[control.dataset.action];
   if(setting){control.disabled=plan.locked||searchingWithoutSelection||setting[0];control.dataset.id=setting[1];}
   if(control.dataset.action==='plan-selection-delete'){
     const label=control.querySelector('span'),text=selected.size>1?`Delete (${selected.size})`:'Delete';
     if(label.textContent!==text){
       label.textContent=text;
       fitPlanCommands(control.closest('#plan-command-bar'));
     }
   }
 }
}
function selectPlanRow(row,event){
 const selection=planSelectionState(),key=planRowKey(row);
 selection.anchor=selectCaseTreeRow(selection.items,key,planRows().map(planRowKey),selection.anchor,event,'folder:');
 if(!state.importSource)state.planStepFocus=selection.items.has(key)?row.dataset.planCase:undefined;
 refreshPlanSelection();
 row.focus({preventScroll:true});
}
for(const type of ['click','keydown']){
 document.addEventListener(type,event=>{
   const row=event.target.closest('#plan-case-list [data-plan-folder],#plan-case-list [data-plan-case]');
   if(!row||event.target.closest('input,select,button:not(.repository-folder-name):not(.folder-collapse)'))return;
   if(type==='keydown'&&!['Enter',' '].includes(event.key))return;
   event.preventDefault();event.stopImmediatePropagation();
   selectPlanRow(row,event);
   const toggle=row.querySelector('[data-action="toggle-plan-folder"]');
   if(!folderDisclosureHit(row,event,toggle))return;
   const id=row.dataset.planFolder,plan=context().plan;
   const filter=planListViewState(),searching=Boolean(filter.planSearch?.trim());
   const collapsed=searching?filter.planSearchCollapse.ids:filter.planCollapsed;
   if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
   if(!searching&&!state.importSource)saveFolderExpansions();
   redrawFolderList($('#plan-case-list'),planCaseTable(plan));
   planRows().find(item=>item.dataset.planFolder===id)?.querySelector('[data-action="toggle-plan-folder"]')?.focus({preventScroll:true});
 },true);
}
const caseFolderTriangle='<svg class="plan-folder-toggle-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M5 3l8 5-8 5z"/></svg>';
function folderDisclosureHit(row,event,toggle){
 if(row?.closest('.scope-picker')){
   if(event.target.closest('input'))return false;
   if(toggle?.contains(event.target))return true;
   if(event.type!=='click'||!event.detail)return false;
   const box=row.querySelector('input'),name=row.querySelector('.repository-folder-name,.execution-folder-name');
   return Boolean(box&&name&&event.clientX>=box.getBoundingClientRect().right&&event.clientX<name.getBoundingClientRect().left);
 }
  if(!toggle||event.ctrlKey||event.metaKey||event.shiftKey||event.repeat)return false;
  if(toggle.contains(event.target))return true;
  if(event.type!=='click'||!event.detail)return false;
  const icon=row.querySelector('.repository-folder-name svg,.execution-folder-name svg');
  return Boolean(icon&&event.clientX<icon.getBoundingClientRect().left);
}
function redrawFolderList(list,html){
 const scrollTop=list.querySelector('.repository-scroll').scrollTop;
 list.innerHTML=html;
 list.querySelector('.repository-scroll').scrollTop=scrollTop;
 syncCaseSelections();
}
function caseStepsMarkup(method){
   const rows=planMethodRows(method);
   if(!rows.length)return 'No test steps declared in case.py.';
   const groups=[];
   for(const [step,description,check] of rows){
     if(!check||!groups.length)groups.push([]);
     groups.at(-1).push(check
       ? '<div class="plan-check"><span>'+escape(step)+'</span><p>'+escape(description)+'</p></div>'
       : '<div class="plan-action-label">'+escape(step)+'</div><h3>'+escape(description)+'</h3>');
   }
   return groups.map(parts=>'<section class="plan-reading-step">'+parts.join('')+'</section>').join('');
}
const caseNameParts=name=>/^([A-Za-z]+(?:-\d+)+)\s+(.+)$/.exec(name);
function caseListCaption(name, execution=null) {
    const parts=caseNameParts(name);
    const code=parts?`<span class="plan-list-code" data-no-translate>${escape(parts[1])}</span>`:'';
    const title=escape(parts?parts[2]:name);
    if(!execution)return `<span class="plan-case-caption"><span>${code}${title}</span></span>`;
    const tail=execution.suffix?`<span class="execution-suffix"> - ${escape(execution.suffix)}</span>`:'';
    return `<span class="plan-case-caption" title="${escape(execution.full)}"><span>${code}<span class="execution-title">${title}</span>${tail}</span></span>`;
}
function orderedTreeChildren(folders,cases,order){
  const rows=folders.map(folder=>({key:'folder:'+folder.id,folder}))
    .concat(cases.map(tc=>({key:tc.id,tc})));
  if(order?.length){
    const rank=new Map(order.map((key,index)=>[key,index]));
    rows.sort((a,b)=>(rank.get(a.key)??rank.size)-(rank.get(b.key)??rank.size));
  }
  return rows;
}
function treeChildren(folders,cases,order,renderFolder,renderCase){
  return orderedTreeChildren(folders,cases,order).map(row=>row.folder?renderFolder(row.folder):renderCase(row.tc)).join('');
}
const noCaseSearchResults='<tr><td>No Test Case</td></tr>';
function planTreeChildren(plan,parent,renderFolder,renderCase,matches=()=>true){
  return treeChildren((plan.folders||[]).filter(f=>(f.parent_id||null)===parent).sort((a,b)=>a.position-b.position),
    plan.testcases.filter(c=>(c.folder_id||null)===parent&&matches(c)),plan.tree_order?.[parent||''],renderFolder,renderCase);
}
function planCaseLabel(c){
  return automation(c.automation)+caseListCaption(c.tc_name);
}
function planFolderLabel(name,count){
  return icon('folderOutline')+'<strong data-no-translate>'+escape(name)+'</strong>'+(count===undefined?'':`<span class="repository-folder-count">(${count})</span>`);
}
function planFolderLocation(plan,folder){
  return folder ? plan.name+' / '+(folder.folder_path||folder.name) : plan.name;
}
function planCaseTable(plan) {


  const chosen=planSelection();for(const key of chosen){if(key==='folder:')continue;const at=key.indexOf(':'),id=key.slice(at+1);if(key.startsWith('case:')?!plan.testcases.some(c=>c.id===id):!plan.folders.some(f=>f.id===id))chosen.delete(key);}
  const filter=planListViewState(),query=(filter.planSearch||'').trim().toLowerCase();
  filter.planCollapsed=savedFolderCollapse('plan:'+plan.id,plan.folders);
  if(filter.planSearchCollapse?.plan!==plan.id||filter.planSearchCollapse.query!==query){
    filter.planSearchCollapse={plan:plan.id,query,ids:new Set()};
  }
  const collapsed=query?filter.planSearchCollapse.ids:filter.planCollapsed;
  const caseRow=(c,depth)=>{
    const caption=executionCaseName(c);
    const label=automation(c.automation)+caseListCaption(caption.base,caption);
    const canUpdate=state.planVersionCheck?.planId===plan.id&&state.planVersionCheck.updates.has(c.id);
    const update=canUpdate?button(icon('caseUpdate'),'update-plan-case','plan-version-update',`aria-label="Update" title="Update" aria-haspopup="dialog" data-id="${escape(c.id)}" ${plan.locked?'disabled':''}`):'';
    return `<tr tabindex="0" data-plan-case="${escape(c.id)}" draggable="${!plan.locked}" style="--depth:${depth}"><td><div class="case-selection-label"><strong>${label}</strong>${update}</div></td></tr>`;
  };
  const disclosure=(id,contents)=>contents?
    button(caseFolderTriangle,'toggle-plan-folder','folder-collapse',`data-id="${escape(id)}" aria-label="Toggle folder" aria-expanded="${!collapsed.has(id)}"`):
    '<span class="folder-collapse-spacer" aria-hidden="true"></span>';
  const children=(parent,depth,parentPath)=>planTreeChildren(plan,parent,f=>{
    const path=parentPath+'/'+f.name;
    const descendants=children(f.id,depth+1,path);
    if(query&&!descendants)return '';
    return `<tr tabindex="0" class="repository-folder-row" data-plan-folder="${escape(f.id)}" draggable="${!plan.locked}" style="--depth:${depth}"><td><div class="repository-folder-line">${disclosure(f.id,descendants)}<button class="repository-folder-name" data-action="select-plan-folder" data-id="${escape(f.id)}" aria-pressed="${state.planFolder===f.id}" title="${escape(path)}">${planFolderLabel(f.name)}</button></div></td></tr>${collapsed.has(f.id)?'':descendants}`;
  },c=>caseRow(c,depth),c=>KeywordSearch.matches(sourceSearchText(c),query));
  const rows=children(null,1,plan.name);
  const body=query&&!rows?noCaseSearchResults:`<tr tabindex="0" class="repository-folder-row" data-plan-folder=""><td><div class="repository-folder-line">${disclosure('',rows)}<button type="button" class="repository-folder-name" aria-pressed="${chosen.has('folder:')}" title="${escape(plan.name)}">${planFolderLabel(plan.name,plan.testcases.length)}</button></div></td></tr>${rows?(collapsed.has('')?'':rows):`<tr><td>No Test Cases</td></tr>`}`;
  return `<div class="table-wrap repository-scroll"><table id="repository-table" class="case-list-tree repository-hierarchy case-list-columns" aria-label="Plan folders and Test Cases"><tbody>${body}</tbody></table></div>`;
}
function importPickChildren(source){
 const tree=new Map([['root:',[]]]);
 const root=source.folders.find(f=>f.is_root)?.id;
 const parentKey=id=>!id||id===root?'root:':'folder:'+id;
 for(const folder of source.folders)if(!folder.is_root)tree.set('folder:'+folder.id,[]);
 for(const folder of source.folders)if(!folder.is_root)tree.get(parentKey(folder.parent_id))?.push('folder:'+folder.id);
 for(const c of source.cases)tree.get(parentKey(c.folder_id))?.push('case:'+c.id);
 return tree;
}
function refreshImportSelection(){
 const source=state.importSource,counter=$('#import-selected-count');
 if(!source||!counter)return;
 const selected=state.importSelection;
 const folders=[...selected].filter(key=>key.startsWith('folder:')).length;
 counter.textContent='Selected Folders: '+folders+' / Cases: '+(selected.size-folders);
 const total=source.cases.length+source.folders.filter(f=>!f.is_root).length;
 for(const row of $$('#import-source-list [data-import-kind]')){
   const key=importRowKey(row),box=row.querySelector('input');
   box.checked=key==='root:'?total>0&&selected.size===total:selected.has(key);
   box.disabled=state.importBusy||state.importCommitted||(key==='root:'&&!total);
 }
 $('#plan-import-submit').disabled=!selected.size||state.importBusy||state.importLoading||state.importCommitted;
 $('#import-workspace-source').disabled=state.importBusy||state.importLoading||state.importCommitted;
}
function importRowKey(row){return row.hasAttribute('data-import-root')?'root:':row.dataset.importKind+':'+row.dataset.importId;}
document.addEventListener('click',event=>{
 const row=event.target.closest('#import-source-list [data-import-kind]');
 if(!row||state.importBusy||state.importLoading)return;
 if(row.dataset.importKind==='folder'&&!event.target.closest('input')){
   const disclosure=row.querySelector('.folder-collapse');
   if(event.target.closest('.folder-collapse'))return;
   const checkboxRight=row.querySelector('input').getBoundingClientRect().right;
   const iconLeft=row.querySelector('.import-pick-name').getBoundingClientRect().left;
   if(event.clientX>=checkboxRight&&event.clientX<iconLeft){
     disclosure?.click();return;
   }
 }
 const key=importRowKey(row),source=state.importSource,selected=state.importSelection;
 const remove=key==='root:'?selected.size===source.cases.length+source.folders.filter(f=>!f.is_root).length:selected.has(key);
 function toggle(k){
   if(k!=='root:'){if(remove)selected.delete(k);else selected.add(k);}
   for(const child of source.pickChildren.get(k)||[])toggle(child);
 }
 toggle(key);refreshImportSelection();
});
function importSourceTable(){
  const source=state.importSource;
  const searchText=source.type==='repository'?c=>repositorySearchText(c,source.historyDirectory.get(c.id)?.names):sourceSearchText;
  const query=(state.importSearch||'').toLowerCase().trim();
  const emptyRow=query?noCaseSearchResults:'<tr><td>No Test Cases</td></tr>';
  if(state.importSearchCollapse?.query!==query){
    state.importSearchCollapse={query,ids:new Set()};
  }
  state.importCollapsed=savedFolderCollapse(folderExpansionScope('import'),source.folders);
  const collapsed=query?state.importSearchCollapse.ids:state.importCollapsed;
  const checkbox=name=>`<input type="checkbox" aria-label="Select ${escape(name)}">`;
  const indent='<span class="import-pick-indent" aria-hidden="true"></span>';
  const caseRow=(c,depth)=>`<tr data-import-kind="case" data-import-id="${escape(c.id)}" style="--depth:${depth}"><td><div class="import-pick-line">${checkbox(c.name)}${indent}<span class="folder-collapse-spacer"></span><span class="import-pick-name">${automation(c.automation)}${caseListCaption(c.name)}</span><span class="help case-source-version" data-no-translate>${sourceDateLabel(c)}</span></div></td></tr>`;
  function children(parent,depth,parentPath){
    const id=parent?.id??null;
    const folders=source.folders.filter(f=>(f.parent_id||null)===id).sort((a,b)=>a.position-b.position);
    const cases=source.cases.filter(c=>(c.folder_id||null)===id&&KeywordSearch.matches(searchText(c),query));
    const order=source.type==='plan'?source.tree_order?.[id||'']:parent?.child_order;
    return treeChildren(folders,cases,order,f=>folderRow(f,depth,parentPath),c=>caseRow(c,depth));
  }
  function folderRow(f,depth,parentPath){
    const path=parentPath?parentPath+'/'+f.name:f.name;
    return renderFolder(f,depth,path,children(f,depth+1,path));
  }
  function renderFolder(f,depth,path,contents){
    if(query&&!contents)return '';
    const open=!collapsed.has(f.id);
    const toggle=contents?button(caseFolderTriangle,'toggle-import-folder','folder-collapse',`data-id="${escape(f.id)}" aria-label="Toggle folder" aria-expanded="${open}"`):
      '<span class="folder-collapse-spacer" aria-hidden="true"></span>';
    const children=f.is_root&&!contents?emptyRow:open?contents:'';
    return `<tr ${f.is_root?'data-import-root':''} class="repository-folder-row" data-import-kind="folder" data-import-id="${escape(f.id)}" style="--depth:${depth}"><td><div class="import-pick-line">${checkbox(f.name)}${indent}${toggle}<span class="repository-folder-name import-pick-name" title="${escape(path)}">${planFolderLabel(f.name,f.is_root?source.cases.length:undefined)}</span></div></td></tr>${children}`;
  }
  const planSource=source.type==='plan',contents=children(null,planSource?1:0,planSource?source.label:'');
  const rows=planSource?renderFolder({id:'',name:source.label,is_root:true},0,source.label,contents):contents;
  return `<div class="table-wrap repository-scroll"><table class="case-list-tree repository-hierarchy import-source-table" aria-label="Import source folders and Test Cases"><tbody>${rows||emptyRow}</tbody></table></div>`;
}
function importSourceOptions(){
 const target=context().plan?.id,source=state.importSource;
 return '<option value="repository" '+(source?.type==='repository'?'selected':'')+'>Repository</option>'+state.projects.flatMap(p=>p.plans).filter(plan=>plan.id!==target).map(plan=>'<option value="plan:'+escape(plan.id)+'" '+(source?.planId===plan.id?'selected':'')+' data-no-translate>'+escape(plan.name)+'</option>').join('');
}
function importCountText(label,folders,cases,includedFolders=0,includedCases=0){
 const included=folders?`, include Folder ${includedFolders} & Case ${includedCases}`:'';
 return `${label} · Folders: ${folders}${included} · Cases: ${cases}`;
}
function importResultDetails(result){
 return result?[
   ['Folders created',result.folders_created],['Folders merged',result.folders_merged],
   ['Cases imported',result.added.length],['Cases updated',result.updated.length],['Cases skipped',result.skipped.length]
 ].filter(([,count])=>count>0).map(([label,count])=>`<div>${label}: ${escape(count)}</div>`).join(''):'';
}
function importSourcePane(){
 return '<section class="import-source-pane" aria-label="Import source"><header class="import-pane-heading"><select id="import-workspace-source" aria-label="Import source">'+importSourceOptions()+'</select><label><span class="sr-only">Find Source Test Case</span><input id="import-source-search" type="search" placeholder="Find Source Test Case" value="'+escape(state.importSearch||'')+'"></label></header><div class="import-count-row" id="import-selected-count" role="status"></div><div id="import-source-list">'+importSourceTable()+'</div></section>';
}
function renderImportWorkspace(){
 let dialog=$('#plan-import-workspace-dialog');
 if(!dialog){
   dialog=document.createElement('dialog');
   dialog.id='plan-import-workspace-dialog';
   dialog.setAttribute('aria-labelledby','import-cases-title');
   dialog.addEventListener('cancel',event=>{
     event.preventDefault();
     if(!state.importBusy)closeImportWorkspace().catch(error=>toast(error.message,true));
   });
   $('#workspace').append(dialog);
 }
 dialog.innerHTML='<header><h2 id="import-cases-title">Import Test Cases</h2><p>Destination: <strong data-no-translate>'+escape(state.importTargetPath)+'</strong></p></header>'+(state.importSource?importSourcePane():'<section class="import-source-pane"><p data-import-loading>Loading source…</p></section>')+'<footer class="dialog-commands">'+button('Import','submit-picked-cases','primary','id="plan-import-submit" disabled')+button('Cancel','close-import-source')+'</footer>';
 if(!dialog.open)dialog.showModal();
 refreshImportSelection();
}
async function planPage(project, plan) {
  if(!plan.testcases.some(c=>c.id===state.caseId))state.caseId=null;
  let contents;
  if(state.panel==='add-repository'){
    state.repository=await api('/api/repository/testcases');state.repositoryFolders=await api('/api/repository/folders');
    contents=`${planCommandBar()}<div class="toolbar"><h2>Add from Repository</h2>${button('Back to Plan','close-panel')}</div>${repositoryWorkspace(true,plan)}`;
  }else{
    const left=`${planCommandBar()}<div class="repository-list" id="plan-case-list">${planCaseTable(plan)}</div>`;
    contents=casePreviewLayout('plan-step-layout','plan-step-preview',left,`<div class="plan-step-heading">
    <div class="plan-preview-topline"><small class="plan-case-code"></small><div class="plan-case-info" hidden>
    <time title="Case Version" data-no-translate></time><span data-feature-id data-no-translate></span></div></div>
    <div class="case-preview-title"><h2></h2><span class="plan-suffix-row" hidden><span class="plan-case-note" data-no-translate></span>
    ${button(icon('edit')+'<span>Edit Name Suffix</span>','edit-case-note','plan-suffix-edit','aria-label="Edit Name Suffix" aria-haspopup="dialog" data-configure-case disabled')}</span></div>
    <div class="plan-preview-modes" hidden>
    ${button('Test Step','show-plan-preview','','data-preview-mode="step" aria-pressed="false"')}
    ${button('Python Code','show-plan-preview','','data-preview-mode="code" aria-pressed="false"')}
    ${parameterButton('plan-case-parameters')}</div></div><div class="plan-step-scroll"></div>`);
  }
  return (plan.locked?'<div class="notice info">A Task is running. Plan structure and Task scope are locked. Only the running Test Case’s Python file and parameters are locked.</div>':'')+contents;
}

function folderPage(plan) {
 return `<div class="toolbar"><p class="help">Organize Test Cases in root folders and one level of children.</p>${button('New folder','new-folder','',plan.locked?'disabled':'')}</div>${plan.folders.map(folder=>`<form class="folder-form inline-form" data-id="${escape(folder.id)}"><div class="fields"><label class="field"><span>Folder name</span><input name="name" value="${escape(folder.name)}" required ${plan.locked?'disabled':''}></label><label class="field"><span>Parent folder</span><select name="parent_id" ${plan.locked?'disabled':''}><option value="">Plan root</option>${plan.folders.filter(f=>f.id!==folder.id&&!f.folder_path.startsWith(folder.folder_path+'/')).map(f=>`<option value="${escape(f.id)}" ${folder.parent_id===f.id?'selected':''}>${escape(f.folder_path)}</option>`).join('')}</select></label></div><div class="form-actions"><button ${plan.locked?'disabled':''}>Save folder</button>${button('Delete folder','delete-folder','danger',`data-id="${escape(folder.id)}" ${plan.locked?'disabled':''}`)}<span class="help">${plan.testcases.filter(c=>c.folder_id===folder.id).length} direct Test Cases</span></div></form>`).join('')||empty('No folders yet','Create a folder to organize this Plan’s Test Cases.',button('New folder','new-folder','primary'))}`;
}
function caseRows(plan) { return plan.testcases.map(c=>`<button class="case-row" data-action="select-case" data-id="${escape(c.id)}" data-search="${escape(c.tc_name.toLowerCase())}" data-folder="${escape(c.folder_id||'')}" aria-pressed="${c.id===state.caseId}"><strong>${automation(c.automation)}${escape(c.tc_name)}</strong><span class="help">${escape(c.folder_path||'Unfiled')}${c.script_kind!=='single'?' · Retired':''}</span></button>`).join(''); }
let parameterFieldId=0;
function parameterFields(metadata, settings, disabled=false) {
  return Object.entries(metadata.parameters||{}).map(([key,spec])=>{
    const id='case-parameter-'+(++parameterFieldId);
    const name=key.replace(/_+/g,' ').trim().replace(/\b[a-z]/g,c=>c.toUpperCase());
    const description=spec.description?.trim(),reference=spec.reference?.trim();
    const hints=[description&&id+'-description',reference&&id+'-reference'].filter(Boolean).join(' ');
    const value=settings[key];
    const input=spec.type==='boolean' ? 'type="checkbox"'+(value?' checked':'')
      : (spec.type==='string'?'type="text"':'type="number" required step="'+(spec.type==='integer'?'1':'any')+'"')+
        ' value="'+escape(value)+'"';
    return `<div class="field parameter-field">
      <label class="parameter-label" for="${id}">${escape(name)}</label>
      ${description?`<p class="parameter-description" id="${id}-description">${escape(description)}</p>`:''}
      <input id="${id}" name="p:${escape(key)}" ${input} ${disabled?'disabled':''} ${hints?'aria-describedby="'+hints+'"':''}>
      ${reference?`<p class="parameter-reference" id="${id}-reference">${escape(reference)}</p>`:''}
    </div>`;
  }).join('');
}
function planCaseReference(plan,id){
 const c=plan.testcases.find(item=>item.id===id);if(!c)throw Error('Test Case not found.');
 const project=state.projects.find(p=>p.plans.some(item=>item.id===plan.id));
 return {kind:'plan',planId:plan.id,caseId:c.id,name:c.tc_name,contextLabel:(project?.name||'')+' / '+plan.name};
}
function repositoryCaseReference(id){const c=state.repository.find(item=>item.id===id);if(!c)throw Error('Test Case not found.');return {kind:'repository',caseId:id,name:c.name,contextLabel:'Repository'};}
async function loadCase() {
  const {plan}=context(); if(!plan||state.route[4]==='task'||state.tab!=='cases'||state.panel==='add-repository') return;
  const tc=plan.testcases.find(c=>c.id===state.caseId); const target=$('#case-editor'); if(!tc||!target) return;
  if(tc.script_kind!=='single') { target.innerHTML=`<h2>${escape(tc.tc_name)}</h2><div class="notice">Step-based editing and execution are retired. Existing Task evidence remains available.</div>${button('Delete retired Test Case','delete-case','danger')}`; return; }
  const requested=tc.id, generation=state.generation; target.innerHTML='<div class="loading">Loading Test Case…</div>';
  const def=await api(`/api/plans/${plan.id}/testcases/${tc.id}/definition`);
  if(state.caseId!==requested||generation!==state.generation||!target.isConnected) return;
  $$('.case-row').forEach(row=>row.setAttribute('aria-pressed',String(row.dataset.id===requested)));
  state.definition=def;
  const onlyParameters=state.planCaseView!=='source';
  if(!onlyParameters){target.innerHTML=`<h3>Python source</h3><pre class="log code">${escape(def.source)}</pre>`;return;}
  target.innerHTML=`${def.editing_locked?'<div class="notice">This Test Case is running. Editing becomes available when it finishes.</div>':''}<h3>Editable parameters</h3><form id="case-form"><div class="fields">${parameterFields(def.metadata,def.settings,def.editing_locked)}</div>${!Object.keys(def.metadata.parameters||{}).length?'<p class="help">No editable parameters declared.</p>':''}<div class="form-actions"><button class="primary" ${def.editing_locked?'disabled':''}>Save Plan</button><span class="help" id="save-state">Saved · applies to all Tasks</span></div></form>`;
}
async function taskPage(project,plan,task) {
  if(!task.testcases.some(c=>c.id===state.caseId)) state.caseId=task.testcases[0]?.id||null;
  const scope=state.tab==='scope'; const needs=task.testcases.filter(c=>c.needs_retest).length;
  const toolbar=button('Generate report','report','',`data-id="${escape(task.id)}" ${task.execution_active?'disabled':''}`);
  let content;
  if(state.tab==='settings') content=await settingsPage(task);
  else if(scope) {
    content=`<p>Choose the Plan Test Cases included in this Task. Edit all test parameters in the <a href="${path(project,plan)}">Plan</a>.</p><div class="toolbar"><div class="actions">${repoIcon('Select all','scope-all','checkAll',plan.locked?'disabled':'')}${repoIcon('Clear selection','scope-none','clearSelection',plan.locked?'disabled':'')}</div><span class="help" id="scope-count">${state.scope.size} selected</span></div><form id="scope-form"><div class="table-wrap"><table class="test-case-scope-list"><thead><tr><th>Include</th><th>Test Case</th><th>Folder</th><th>Latest source date</th></tr></thead><tbody>${plan.testcases.map(c=>`<tr><td class="check"><input type="checkbox" data-scope="${escape(c.id)}" aria-label="Include ${escape(c.tc_name)}" ${state.scope.has(c.id)?'checked':''} ${plan.locked||c.script_kind!=='single'?'disabled':''}></td><td>${automation(c.automation)}${escape(c.tc_name)}${c.script_kind!=='single'?'<p class="help">Retired — single .py required</p>':''}</td><td>${escape(c.folder_path||'Unfiled')}</td><td>${sourceDateLabel(c)}</td></tr>`).join('')}</tbody></table></div><div class="form-actions"><button class="primary" ${plan.locked?'disabled':''}>Save Task scope</button><span class="help">Removing a case also removes its current Task result and logs.</span></div></form>`;
  }
  else content=taskExecutionContent(project,plan,task);
  return breadcrumbs()+heading(task.name,'Task · '+plan.name,toolbar)+(state.panel==='rename-task'?nameForm(state.panel,task.name):'')+(needs?`<div class="notice">Rerun needed for ${needs} Test Case(s). Existing results and logs remain available; rerun those cases before using the report.</div>`:'')+(task.execution_active?'<div class="notice info">Execution is active. Scope is locked until execution finishes or stops.</div>':'')+tabs([['settings','Connection settings'],['scope','Task scope'],['execution','Execution & results']],state.tab)+content;
}
function taskExecutionContent(project,plan,task){return executionControlsContent(project,plan,task);}

// Execution rows and dialogs retain stable Task/Plan/Case identities across monitoring refreshes.
function monitoredIds(view){
 const ids=new Set(view.pins);
 for(const t of view.available||[])if(['Waiting','Interrupted'].includes(t.execution_phase))ids.add(t.id);
 return ids;
}
function resourceConflict(conflicts){
 const items=conflicts.map(c=>'<div><span>'+escape(c.resource)+' · '+escape(c.address)+'</span><button data-conflict="'+escape(c.task_id)+'">'+escape(c.name)+'</button></div>').join('');
 const dialog=repoDialog('Resource Conflict','<p>These resources are reserved. Select a Task to view it.</p><div class="execution-matches resource-conflicts">'+items+'</div>');
 dialog.querySelectorAll('[data-conflict]').forEach(b=>b.onclick=()=>{
   dialog.close();
   switchExecutionTask(b.dataset.conflict).catch(e=>toast(e.message,true));
 });
}
async function stopManagedTask(task){
 const dialog=repoDialog('Stop Execution','<strong data-no-translate>'+escape(task.name)+'</strong><p>Stop this execution and cancel all remaining test cases in this Task?</p>',
   '<button data-action="repo-close" autofocus>Cancel</button><button class="danger" data-stop-confirm>Stop</button>');
 dialog.querySelector('[data-stop-confirm]').onclick=async event=>{
   const control=event.currentTarget;
   control.disabled=true;
   try{
     await api('/api/tasks/'+task.id+'/execution/stop','POST',{execution_token:task.execution_id});
     task.stop_requested=true;
     executionPolledAt=0;
     dialog.close();syncExecutionControls();
   }catch(error){dialog.querySelector('[role=alert]').textContent=error.message;control.disabled=false;}
 };
}
async function openSafety(task){
 const url='/api/tasks/'+encodeURIComponent(task.id)+'/execution/safety';
 const view=await api(url);
 if(!view.run_id){toast('No safety record for this Task.');return;}
 const item=[...view.cleanup].reverse().find(c=>!['Completed','Waived'].includes(c.state));
 const actions=view.actions||[];
 const labels={verify_stopped:'Verify worker termination',resolve_write:'Resolve outstanding writes',recheck:'Check restoration without writing',retry:'Retry restoration after verification',manual:'Confirm manual restoration',waive:'Waive this cleanup',release:'Release retained lock',resume:'Resume after safety review'};
 const details=value=>'<pre>'+escape(JSON.stringify(value,null,2))+'</pre>';
 const fold=(title,value)=>'<details><summary>'+escape(title)+'</summary>'+details(value)+'</details>';
 const warning=text=>'<p class="safety-warning">'+escape(text)+'</p>';
 const progress=view.progress||{};
 const body='<section class="safety-review"><h3>'+escape(task.name)+' · '+escape(view.phase||'Closed')+'</h3>'+
   '<p>Resource lock · '+escape(view.state)+' · '+escape(view.run_id)+'</p>'+
   '<ul>'+view.resources.map(r=>'<li>'+escape(r.join(' · '))+'</li>').join('')+'</ul>'+
   (view.provisional_status?warning('Pending safety review · '+executionStatuses[view.provisional_status]):'')+
   (view.orphan?warning('Verify that previous workers and connections have stopped.'): '')+
   (view.unresolved?warning('Outstanding write. Verify the device before continuing. Stop the run before recording a manual resolution.'):'')+
   (view.state==='Held'?warning('This group remains locked until its physical disposition is verified.'): '')+
   (progress.error?warning(progress.error.source+' · '+progress.error.message):'')+
   (progress.blocked||[]).map(warning).join('')+
   (progress.steps||[]).map(s=>fold(['Step '+s.step_number,s.status,s.outcome?.outcome,...Object.values(s.checkpoints).map(c=>c.judgement||c.status)].filter(Boolean).join(' · '),s)).join('')+
   (view.cleanup.length?'<h3>Cleanup · latest first</h3>':'')+
   [...view.cleanup].reverse().map(c=>fold(c.key+' · '+c.state+(c.reason?' · '+c.reason:''),c)).join('')+
   fold('Audit history',view.audit)+
   (view.desktop_login && view.operator?'<p>Signed in as '+escape(view.operator)+' for up to 15 minutes. <button type="button" data-signout>Sign out</button></p>':'')+
   (view.operator_required?warning('An authenticated safety operator is required for the next action.'): '')+
   (view.operator_required && view.desktop_login?
     '<p>From the BMCAgent folder run <code>.\\safety-login.cmd</code> on this computer. Enter the one-time code within 60 seconds.</p>'+
     '<label>Windows sign-in code<input type="password" autocomplete="off" maxlength="32" data-login-code></label> <button type="button" data-signin>Sign in</button>':'')+
   (actions.length?'<form><label>Action'+(item?' · '+escape(item.key):'')+'<select name="action" required><option value="">Choose an action</option>'+
    actions.map(a=>'<option value="'+escape(a)+'">'+escape(labels[a])+'</option>').join('')+'</select></label>'+
    '<div data-checks></div><label>Reason<textarea name="reason" required></textarea></label>'+
    '<label>Evidence or reference (omit credentials)<textarea name="evidence" required></textarea></label>'+
    '<button class="primary" type="submit">Submit</button></form>':'')+'</section>';
 const dialog=repoDialog('Execution safety',body,'<button data-refresh>Refresh</button><button data-action="repo-close">Close</button>');
 const alert=dialog.querySelector('[role=alert]');
 dialog.querySelector('[data-refresh]').onclick=async()=>{
   try{await openSafety(task);dialog.close();}catch(error){alert.textContent=error.message;}
 };
 for(const button of dialog.querySelectorAll('[data-signin],[data-signout]')){
   button.onclick=async()=>{
     button.disabled=true;
     const input=dialog.querySelector('[data-login-code]');
     try{
       if(input){
         const code=input.value.trim();
         input.value='';
         safetySession=(await api('/api/operator/login','POST',{code})).session;
       }else{
         await api('/api/operator/logout','POST',{});
         safetySession='';
       }
       await openSafety(task);dialog.close();
     }catch(error){alert.textContent=error.message;button.disabled=false;}
   };
 }
 const form=dialog.querySelector('form');
 if(!form)return;
 const check=(name,label)=>'<label class="safety-check"><input type="checkbox" name="'+name+'" required> '+escape(label)+'</label>';
 const stopped=check('workers_stopped','All workers have stopped')+check('connections_closed','All connections are closed');
 form.elements.namedItem('action').onchange=event=>{
   const action=event.target.value;
   let html='';
   if(action==='verify_stopped'||action==='release')html=stopped;
   if(action==='release')html+='<label>Physical disposition<select required name="disposition"><option value="">Choose disposition</option>'+
     ['verified_safe','isolated','repair','scrapped','replaced','reassigned'].map(v=>'<option value="'+v+'">'+v.replace('_',' ')+'</option>').join('')+'</select></label>';
   if(action==='manual')html=check('verified','Verified · '+item.manual_check);
   if(action==='resolve_write')html=check('settled','All outstanding writes have been investigated and settled');
   if(action==='waive')html=warning('Waiving cancels remaining cases and retains the resource lock.')+
     '<label>Disposition<input required name="disposition"></label>'+
     (item.state==='Pending'?'<label>Why cleanup cannot run<textarea required name="impossible"></textarea></label>':'');
   form.querySelector('[data-checks]').innerHTML=html;
   alert.textContent='';
 };
 form.onsubmit=async event=>{
   event.preventDefault();
   const payload=Object.fromEntries(new FormData(form));
   const action=payload.action;
   payload.run_id=view.run_id;
   if(view.execution_token)payload.execution_token=view.execution_token;
   if(['manual','recheck','retry','waive'].includes(action))payload.key=item.key;
   if(action==='manual')payload.criteria=item.manual_check;
   for(const box of form.querySelectorAll('input[type=checkbox]'))payload[box.name]=box.checked;
   const submit=form.querySelector('button');
   submit.disabled=true;alert.textContent='';
   try{
     const response=await api(url,'POST',payload);
     if(response.confirmation){
       if(!dialog.open)return;
       const confirm=repoDialog('Confirm '+labels[action],'<section class="safety-review"><p>'+escape(task.name)+' · '+escape(response.actor)+'</p>'+details(response.details)+'</section>',
         '<button data-action="repo-close" autofocus>Cancel</button><button class="danger" data-confirm>Confirm</button>');
       const accepted=await new Promise(resolve=>{
         confirm.onclose=()=>resolve(false);
         confirm.querySelector('[data-confirm]').onclick=()=>{resolve(true);confirm.close();};
       });
       if(!accepted)return;
       await api(url,'POST',{...payload,confirmation:response.confirmation});
     }
     executionPolledAt=0;
     dialog.close();toast('Safety action recorded.');
   }catch(error){alert.textContent=error.message;}
   finally{submit.disabled=false;}
 };
}

function resumeManagedTask(task){
 const current=task.testcases.find(c=>c.id===task.current_case_id);
 const option=(value,label,checked=false,disabled=false)=>'<label><input type="radio" name="recovery" value="'+value+'" '+(checked?'checked ':'')+(disabled?'disabled':'')+'> '+label+'</label>';
 const dialog=repoDialog('Resume Execution','<div class="execution-recovery"><strong>'+escape(task.name)+'</strong><span>'+escape(current?.tc_name)+'</span><p>'+escape(task.interruption)+'</p>'+
   option('checkpoint','Resume from last checkpoint',task.can_resume,!task.can_resume)+
   option('restart','Restart current test case',false,task.can_restart===false)+option('skip','Skip current test case (Block)',false,task.can_restart===false)+
   '<small>Check that the DUT is ready before restarting or skipping a Case.</small></div>',
   '<button data-connect>Connection</button><button data-action="repo-close">Cancel</button><button class="primary" data-recover>'+(task.retry?'Retry':'Resume')+'</button>');
 dialog.querySelector('[data-connect]').onclick=()=>{dialog.close();TaskInfoDrawer.open(task.id,'connection');};
 dialog.querySelector('[data-recover]').onclick=async event=>{
   const submit=event.currentTarget,action=dialog.querySelector('[name=recovery]:checked')?.value,alert=dialog.querySelector('[role=alert]');
   if(!action){alert.textContent='Choose a recovery action.';return;}
   submit.disabled=true;
   try{
     await api('/api/tasks/'+task.id+'/execution/resume','POST',{execution_token:task.execution_id,action});
      dialog.close();executionPolledAt=0;executionView().inspecting=null;
      if(context().task?.id===task.id){
        selectionRevision++;
        context().task.execution_phase='Running';
        context().task.execution_id=null;
        syncExecutionControls();
        const active=context().task;
        readExecutionSnapshot(active).then(snapshot=>{
          if(context().task===active)applyExecutionSnapshot(snapshot);
        }).catch(()=>{executionPolledAt=0;});
      }
     toast(action==='skip'?'Case marked Block.':'Checking required connections…');
   }catch(error){alert.textContent=error.message;submit.disabled=false;}
 };
}
async function focusRequest(id,caseId){
 if(!$('#execution-panel')){
   if(!discard())return;
   executionView().active=id;state.pendingResponse={id,caseId};
   location.hash='#/execution';return;
 }
 await switchExecutionTask(id,caseId);
 if(context().task?.id===id)$('.execution-log-pane [name=value]')?.focus();
}
const notificationKey='bmc-execution-notifications-v1';
let preferences={desktop:true,sound:true,repeat:false,minutes:5};
try{Object.assign(preferences,JSON.parse(localStorage.getItem(notificationKey)||'{}'));}catch{}
let attention=[],attentionPending=false,audioContext;
const notified=new Map();
function renderAttention(){
 const icon=$('#navigator a[href="#/execution"] .sidebar-icon');
 if(!icon)return;
 const count=attention.filter(t=>t.execution_phase==='Waiting').length;
 let badge=icon.querySelector('.execution-badge');
 if(!count){badge?.remove();icon.parentElement.title='Execution';return;}
 if(!badge){badge=document.createElement('span');badge.className='execution-badge';icon.append(badge);}
 badge.textContent=count>9?'9+':String(count);
 icon.parentElement.title='Execution · '+count+' waiting';
}
function notificationSettings(){
 const checkbox=(name,label)=>'<label><input name="'+name+'" type="checkbox" '+(preferences[name]?'checked':'')+'> '+label+'</label>';
 const dialog=repoDialog('Notifications','<div class="execution-recovery">'+checkbox('desktop','Desktop notifications')+checkbox('sound','Notification sound')+checkbox('repeat','Repeat reminder')+
   '<label>Reminder interval (minutes) <input type="number" name="minutes" min="1" step="1"></label></div>',
   '<button data-action="repo-close">Cancel</button><button class="primary" data-save-notifications>Save</button>');
 const minutes=dialog.querySelector('[name=minutes]');minutes.value=preferences.minutes;
 dialog.querySelector('[data-save-notifications]').onclick=async()=>{
   if(!minutes.value||!minutes.reportValidity())return;
   for(const key of ['desktop','sound','repeat'])preferences[key]=dialog.querySelector('[name='+key+']').checked;
   preferences.minutes=Number(minutes.value);
   if(preferences.desktop&&window.Notification&&Notification.permission==='default')await Notification.requestPermission();
   try{localStorage.setItem(notificationKey,JSON.stringify(preferences));}catch{toast('Could not save notification preferences.',true);}
   if(preferences.desktop&&window.Notification?.permission!=='granted')toast('Desktop notifications require browser permission.',true);
   dialog.close();
 };
}
document.addEventListener('pointerdown',()=>{
 if(state.serverExecution&&window.AudioContext&&preferences.sound){
   audioContext??=new AudioContext();
   if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
 }
},{passive:true});
function alertOperator(t){
 if(preferences.sound&&audioContext?.state==='running'){
   const o=audioContext.createOscillator(),gain=audioContext.createGain();
   o.frequency.value=740;gain.gain.value=.09;gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.5);
   o.connect(gain).connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+.5);
 }
 if(preferences.desktop&&window.Notification?.permission==='granted'){
   try{
     const n=new Notification('BMCAgent · Response Required',{body:t.name+'\n'+t.case_name,tag:t.prompt_id,silent:true});
     n.onclick=()=>{n.close();window.focus();focusRequest(t.id,t.current_case_id).catch(e=>toast(e.message,true));};
     return n;
   }catch{}
 }
}
let offlineSince=0;
function executionConnectivity(online){
 offlineSince=online?0:offlineSince||Date.now();
 const panel=$('#execution-panel');
 if(!panel)return;
 let notice=panel.querySelector('.execution-offline');
 if(!online&&!notice){
   notice=document.createElement('div');notice.className='execution-offline';notice.setAttribute('role','alert');
   notice.textContent='Connection lost. Reconnecting…';panel.prepend(notice);
 }
 if(online)notice?.remove();
 for(const el of panel.querySelectorAll('.execution-commands,[data-execution-input]'))el.inert=!online;
}
async function checkAttention(){
 if(!state.serverExecution||attentionPending)return;
 attentionPending=true;
 try{
   const {tasks}=await api('/api/execution/attention');
   if(offlineSince)executionPolledAt=0;
   executionConnectivity(true);
   if(JSON.stringify(tasks)!==JSON.stringify(attention))executionPolledAt=0;
   attention=tasks;
   renderAttention();
   for(const [key,entry] of notified)if(!tasks.some(t=>t.prompt_id===key)){entry.notice?.close();notified.delete(key);}
   for(const t of tasks){
     if(!t.prompt_id)continue;
     const last=notified.get(t.prompt_id);
     if(last&&(!preferences.repeat||Date.now()-last.time<preferences.minutes*60000))continue;
     const reading=document.hasFocus()&&executionLogPreview?.taskId===t.id&&executionLogPreview.caseId===t.current_case_id;
     notified.set(t.prompt_id,{time:Date.now(),notice:reading?null:alertOperator(t)});
   }
 }catch(error){if(!error.status||error.status>=500)executionConnectivity(false);}
 finally{attentionPending=false;}
}
async function watchAttention(){
 await checkAttention();
 const age=offlineSince?(Date.now()-offlineSince)/1000:0;
 setTimeout(watchAttention,!offlineSince?2000:age<10?1000:age<30?3000:age<60?5000:10000);
}
setTimeout(watchAttention,500);

function executionBusy(){
 return Boolean(state.executionStarting||context().task?.execution_active||
    (!state.serverExecution&&(state.activeTask||executionView().available?.some(t=>t.execution_active))));
}
function executionCases(task){const filter=executionView().filters?.[task.id]||'all';return task.testcases.filter(c=>filter==='all'||(filter==='automatic'?c.automation==='automatic':['semi_automatic','manual'].includes(c.automation)));}
function executionIconButton(label,action,name,kind='',extra=''){
 return button(icon(name),action,'execution-icon-button '+kind,'title="'+escape(label)+'" aria-label="'+escape(label)+'" '+extra);
}
function selectedExecutionIds(tree){
 return tree.root.eligible.filter(c=>c.selected).map(c=>c.id);
}
function executionRunButton(task,tree){
 if(task.safety_state==='Held')return button('Review lock','execution-safety','primary');
 const safety=task.safety_state?button((executionStatuses[task.provisional_status]||task.execution_phase==='Cleanup'&&'Cleanup'||'Progress')+' · Safety','execution-safety'):'';
 if(task.stop_requested)return safety+button(task.execution_phase==='Interrupted'?'Stop requested':'Stopping…','stop','danger','disabled');
 if(task.execution_phase==='Interrupted')return safety+(task.can_resume===false?'':button(task.retry?'Retry':'Resume','resume-batch','primary'))+button('Stop','stop','danger');
 if(task.execution_phase==='Running'&&!task.execution_id)return button('Checking…','resume-batch','primary','disabled');
 if(task.execution_active)return safety+button(icon('stop')+'Stop','stop','danger');
 const count=selectedExecutionIds(tree).length;
 return (task.safety_state==='Released'?button('Safety history','execution-safety'):'')+button(icon('play')+'Run <span class="execution-run-count">'+count+'</span>','run','primary',!count||executionBusy()||state.executionSelectionBusy?'disabled':'');
}
const executionStatuses={Passed:'PASS',Failed:'FAIL','C-PASS':'C-PASS',Block:'Block',Error:'Error',TBD:'NR',Interrupted:'Interrupted',Running:'Running'};
const judgementPaths={
 Passed:'M4.5 12.5l5 5L20 6.5',
 Failed:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9l6 6m0-6-6 6',
 'C-PASS':'M10.4 4.1q1.6-2.8 3.2 0l8 14q1.2 2.4-1.7 2.4H4.1q-2.9 0-1.7-2.4z M12 9v4.5m0 3.5v.1',
 Error:'M12 3L2 21h20L12 3z M12 9v5m0 3v.2',
 Block:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M5.8 18.2 18.2 5.8',
 TBD:'M6 12h12',
 Interrupted:'M8 5v14M16 5v14',
 Running:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2'
};
function executionCaseName(c){
 const suffix=c.case_note||'';
 const base=c.base_name||c.tc_name;
 return {base,suffix,full:base+(suffix?' - '+suffix:'')};
}
const monitorStatuses=['Passed','C-PASS','Failed','Block','Error','TBD'];
function judgementIcon(status){
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+judgementPaths[status]+'"/></svg>';
}
function monitorStatus(c){
 return Object.hasOwn(executionStatuses,c.status)?c.status:'TBD';
}
function executionTaskDetails(task,info){
 const packages=task.setup?.fw_package;
 function version(component){
   const entry=Array.isArray(packages)&&packages.find(item=>item?.component?.trim().toLowerCase()===component);
   return String(entry?.version??'').trim()||'—';
 }
 const fields=[['Project',info?.project_name||context().project?.name],['SKU',info?.sku_name],
               ['1BMC/BMConf',version('1bmc')+' / '+version('bmconf')]];
 return fields.map(([label,value])=>'<span>'+label+' <b data-no-translate>'+escape(value||'—')+'</b></span>').join('');
}
function monitorRow(taskId,name,task,current){
 const id=escape(taskId),label=escape(name);
 const title=button(label,'execution-switch','monitor-name','data-task="'+id+'" data-no-translate title="'+label+'"');
 if(!task?.testcases)return title+'<span class="monitor-notice">'+(task===null?'Summary unavailable':'Loading…')+'</span>';
 // Count the whole scope. The API aggregate folds Running into TBD.
 const counts={Passed:0,'C-PASS':0,Failed:0,Block:0,Error:0,TBD:0,Running:0,Interrupted:0};
 for(const c of task.testcases)counts[monitorStatus(c)]++;
 const total=task.testcases.length,done=total-counts.Running-counts.TBD-counts.Interrupted;
 const percent=total?Math.round(100*done/total):0;
 const status=(task.safety_state==='Held'?'Held':task.execution_phase)||(task.execution_active||counts.Running?'Running':total&&done===total?'Complete':'Stop');
 const attention=['Waiting','Interrupted','Held'].includes(status);
 const mark=status==='Waiting'?icon('bell'):status==='Interrupted'?judgementIcon('Interrupted'):status==='Complete'?judgementIcon('Passed'):icon(status==='Running'?'play':'stop');
 const kind='monitor-state '+status.toLowerCase();
 const stateLabel=attention?button(mark+status,'execution-attention',kind,'data-task="'+id+'" data-case="'+escape(task.current_case_id)+'"'):'<span class="'+kind+'">'+mark+status+'</span>';
 const results=monitorStatuses.filter(key=>key!=='Error'||counts.Error).map(key=>{
   const description=executionStatuses[key]+' · '+counts[key],kind='monitor-count '+key.toLowerCase();
   const content='<span class="monitor-icon">'+judgementIcon(key)+'</span><b>'+counts[key]+'</b>';
   const attrs='title="'+description+'" aria-label="'+label+' · '+description+'"';
   return key==='Passed'?'<span role="img" class="'+kind+'" '+attrs+'>'+content+'</span>':
     button(content,'execution-matches',kind,attrs+' data-task="'+id+'" data-result="'+key+'" aria-haspopup="dialog"');
 }).join('');
 return title+stateLabel+
   '<span class="monitor-progress" title="Progress · '+done+' completed · '+counts.Running+' running">'+done+' / '+total+' <strong>'+percent+'%</strong></span>'+
   '<div class="execution-result-counts">'+results+'</div>'+
   '<span class="execution-duration" title="Total Duration">'+icon('clock')+'<span>Total Duration</span><strong '+(current?'data-execution-total':'data-peer-total="'+id+'"')+'>'+formatExecutionTime(executionTotal(task))+'</strong></span>';
}
function executionMonitor(task){
 const view=executionView(),global=Boolean($('#execution-panel'));
 const panel=$('.execution-monitor');
 if(!panel||!task||panel.dataset.executionTaskId!==task.id)return;
 const available=new Map(view.available?.map(t=>[t.id,t]));
 const details=$('.execution-task-details');
 if(details){
   const html=executionTaskDetails(task,available.get(task.id));
   if(details._markup!==html){details.innerHTML=html;details._markup=html;}
 }
 const pin=$('[data-action=execution-pin]');
 if(pin)pin.setAttribute('aria-pressed',String(view.pins.has(task.id)));
 const ids=[task.id];
 if(global)for(const id of monitoredIds(view))if(id!==task.id&&available.has(id))ids.push(id);
 const rows=new Map([...panel.children].map(row=>[row.dataset.monitorTask,row]));
 for(const [index,id] of ids.entries()){
   const current=index===0,summary=current?task:view.peers.get(id);
   const markup=monitorRow(id,summary?.name||available.get(id)?.name,summary,current);
   let row=rows.get(id);
   if(!row){
     row=document.createElement('div');row.className='execution-results';row.dataset.monitorTask=id;
     if(current)row.setAttribute('aria-current','true');
     panel.append(row);
   }
   rows.delete(id);
   if(row._markup===markup)continue;
   const focus=row.contains(document.activeElement)?document.activeElement.dataset:null;
   row.innerHTML=markup;row._markup=markup;
   if(focus)$$('button',row).find(b=>b.dataset.action===focus.action&&b.dataset.result===focus.result)?.focus({preventScroll:true});
 }
 for(const row of rows.values())row.remove();
}
// Background summaries are independent of the selected Task and never request logs.
function refreshExecutionPeers(){
 const view=executionView(),panel=$('#execution-panel .execution-monitor');
 if(!panel)return;
 const ids=new Set(view.available.map(t=>t.id));
 for(const id of view.pins)if(!ids.has(id)){view.pins.delete(id);saveExecutionView();}
 const watched=monitoredIds(view);
 for(const id of view.peers.keys())if(!watched.has(id)||id===view.active)view.peers.delete(id);
 for(const id of watched){
   if(id===view.active||view.pending.has(id))continue;
   const request=api('/api/tasks/'+encodeURIComponent(id)+'/summary');
   view.pending.set(id,request);
   request.then(summary=>{
     if(summary.id!==id||!Array.isArray(summary.testcases))throw Error('Invalid Task summary');
     return summary;
   }).catch(()=>null).then(summary=>{
     if(view.pending.get(id)!==request)return;
     view.pending.delete(id);
     if(!panel.isConnected||!monitoredIds(view).has(id)||id===view.active)return;
     view.peers.set(id,summary);
     executionMonitor(context().task);
   });
 }
}
function openExecutionMatches(id,status){
 const current=context().task;
 const task=current?.id===id?current:executionView().peers.get(id);
 if(!task||!monitorStatuses.includes(status))return;
 const items=task.testcases.filter(c=>monitorStatus(c)===status);
 const rows=items.map(c=>{
   const caption=executionCaseName(c);
   const parts=caseNameParts(caption.full);
   return '<div><span class="plan-list-code">'+escape(parts?.[1])+'</span>'+
     '<button type="button" data-monitor-case="'+escape(c.id)+'">'+escape(parts?.[2]||caption.full)+'</button></div>';
 }).join('');
 const dialog=repoDialog(executionStatuses[status]+'．'+task.name,
   '<div class="execution-matches" data-no-translate>'+(rows||'<p>No matching test cases.</p>')+'</div>');
 dialog.classList.add('execution-matches-dialog');
 dialog.querySelector('.execution-matches').onclick=event=>{
   const entry=event.target.closest('[data-monitor-case]');
   if(!entry)return;
   dialog.close();
   switchExecutionTask(id,entry.dataset.monitorCase).catch(e=>toast(e.message,true));
 };
}
function revealExecutionCase(task,caseId){
 const view=executionView(),{plan}=context();
 const tc=plan.testcases.find(c=>c.id===caseId);
 if(!tc||!task.testcases.some(c=>c.id===caseId))throw Error('This Case is no longer in the Task scope.');
 if(!executionCases(task).some(c=>c.id===caseId)){
   view.filters[task.id]='all';
   $('#execution-filter').value='all';
 }
 const collapsed=collapsedExecutionFolders(task);
 collapsed.delete('');
 const parents=new Map(plan.folders.map(f=>[f.id,f.parent_id]));
 for(let id=tc.folder_id;id&&parents.has(id);id=parents.get(id))collapsed.delete(id);
 saveFolderExpansions();
 view.cases[task.id]=caseId;
 view.inspecting=task.execution_active?task.id:null;
 syncExecutionControls();
 const row=$$('[data-execution-case]').find(r=>r.dataset.executionCase===caseId);
 row?.scrollIntoView({block:'nearest'});
 row?.focus({preventScroll:true});
}
async function switchExecutionTask(id,caseId){
 const view=executionView(),picker=$('#execution-task-select');
 if(!discard()){if(picker)picker.value=view.active;return;}
 if(id!==(picker?view.active:context().task?.id)){
   const previous=view.task;
   if(!picker||!view.available.some(t=>t.id===id))throw Error('Task is no longer available.');
   if(previous&&view.pins.has(previous.id))view.peers.set(previous.id,previous);
   view.active=id;view.inspecting=null;state.caseId=null;state.dirty=false;
   const panel=$('#execution-panel');
   const settings=$('.execution-task-header [popovertarget]');
   if(settings)settings.disabled=true;
   panel.inert=true;picker.value=id;
   try{await draw();}
   catch(error){
     if(view.active===id&&panel.isConnected){
       view.active=previous?.id;view.task=previous;picker.value=view.active;panel.inert=false;
       if(settings)settings.disabled=false;
       $('#workspace').setAttribute('aria-busy','false');saveExecutionView();
     }
     throw error;
   }
 }
 const task=context().task;
 if(task?.id!==id)return;
 if(caseId)revealExecutionCase(task,caseId);
 else $('#execution-task-select')?.focus({preventScroll:true});
}
Object.assign(icons,{reportPreview:'M4 3h11l4 4v6 M14 3v5h5 M8 11h5 M8 15h3 M4 3v18h7 M21 21l-3-3 M19 15a4 4 0 1 1-8 0 4 4 0 0 1 8 0',log:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',play:'M7 4l14 8-14 8z',stop:'M5 5h14v14H5z',parameters:'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',scope:'M8 4h12v17H4V4h4 M8 2h8v4H8z M8 11l2 2 5-5 M8 17h8',connection:'M8 3v5 M16 3v5 M6 8h12v3a6 6 0 0 1-12 0z M12 17v4'});
function folderCheckState(cases,isSelected){
 if(!cases.some(isSelected))return 'false';
 return cases.every(isSelected)?'true':'mixed';
}
function updateFolderCheck(box,cases,isSelected){
 const state=folderCheckState(cases,isSelected);
 box.checked=state==='true';
 box.indeterminate=state==='mixed';
 box.setAttribute('aria-checked',state);
}
function restoreMixedExecutionChecks(container){
 // indeterminate is a DOM property and cannot be set in the row HTML.
 for(const box of $$('[data-execution-select][aria-checked="mixed"]',container))box.indeterminate=true;
}
function collapsedExecutionFolders(task){
 return savedFolderCollapse('execution:'+task.id,context().plan.folders);
}
function formatExecutionTime(ms){
 if(!Number.isFinite(ms))return '--:--:--';
 const seconds=Math.floor(Math.max(0,ms)/1000);
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function executionTree(task,plan){
 const members=new Map(executionCases(task).map(c=>[c.id,c]));
 const groups=new Map();
 const childFolders=new Map(),childCases=new Map();
 function append(map,parent,item){
   if(!map.has(parent))map.set(parent,[]);
   map.get(parent).push(item);
 }
 for(const folder of plan.folders)append(childFolders,folder.parent_id||'',folder);
 for(const tc of plan.testcases)if(members.has(tc.id))append(childCases,tc.folder_id||'',members.get(tc.id));
 function branch(id,name,path){
   const folder={id,name,path,children:[],eligible:[]};
   groups.set(id,folder);
   const folders=(childFolders.get(id)||[]).sort((a,b)=>a.position-b.position);
   for(const row of orderedTreeChildren(folders,childCases.get(id)||[],plan.tree_order?.[id])){
     if(row.folder){
       const nested=branch(row.folder.id,row.folder.name,path+'/'+row.folder.name);
       if(nested.children.length)folder.children.push({folder:nested});
       for(const tc of nested.eligible)folder.eligible.push(tc);
     }else{
       folder.children.push(row);
       if(row.tc.script_kind==='single')folder.eligible.push(row.tc);
     }
   }
   return folder;
 }
 const root=branch('',plan.name,plan.name);
 return {root,groups};
}
function executionRows(task,{root}){
 const collapsed=collapsedExecutionFolders(task);

 function branch(node,depth){
   const check=folderCheckState(node.eligible,c=>c.selected);
   const open=!collapsed.has(node.id),selected=check==='true';
   const toggle=node.children.length?button(caseFolderTriangle,'execution-folder','execution-disclosure','data-path="'+escape(node.id)+'" aria-label="Toggle '+escape(node.path)+'" aria-expanded="'+open+'"'):'<span class="execution-disclosure" aria-hidden="true"></span>';
   const name='<span class="execution-folder-name" title="'+escape(node.path)+'">'+planFolderLabel(node.name,node===root?task.testcases.length:undefined)+'</span>';
   const box='<input type="checkbox" data-execution-select aria-checked="'+check+'" aria-label="Select folder '+escape(node.name)+'" '+(selected?'checked ':'')+(executionBusy()||!node.eligible.length?'disabled':'')+'>';
   const row='<tr tabindex="0" class="repository-folder-row" data-execution-folder="'+escape(node.id)+'" aria-selected="'+selected+'" style="--depth:'+depth+'"><td><div class="scope-pick-line">'+box+'<span class="scope-pick-indent"></span>'+toggle+name+'</div></td><td colspan="2"></td></tr>';
   return row+(open?node.children.map(child=>child.folder?branch(child.folder,depth+1):executionCaseRow(task,child.tc,depth+1)).join(''):'');
 }
 const emptyRow=root.children.length?'':'<tr><td colspan="3" class="empty">'+(task.testcases.length?'No matching Test Cases.':'No Test Cases. Use Scope to add cases.')+'</td></tr>';
 return branch(root,0)+emptyRow;
}
function executionCaseRow(task,c,depth){
 const status=monitorStatus(c);
 const caption=executionCaseName(c);
 const label='Result Annotation: '+executionStatuses[status]+' · '+escape(caption.full);
 const glyph=judgementIcon(status);
 const result=button(glyph,'execution-annotation','status '+status.toLowerCase(),
   'data-id="'+escape(c.id)+'" aria-haspopup="dialog" title="'+label+'" aria-label="'+label+'"');
 const name=automation(c.automation)+caseListCaption(caption.base,caption);
 const idle=status==='Running'?'<span class="execution-idle" data-no-translate></span>':'';
 const reason=escape(c.retest_message || 'Rerun needed');
 const reminder=c.needs_retest
   ? '<span class="retest-indicator" tabindex="0" role="img" aria-label="'+reason+'">&#8635;<span class="retest-tooltip" aria-hidden="true">'+reason+'</span></span>'
   : '';
 const box='<label class="execution-case-check"><input type="checkbox" data-execution-select aria-label="Select '+escape(c.tc_name)+'" '+(c.selected?'checked ':'')+(executionBusy()||c.script_kind!=='single'?'disabled':'')+'></label>';
 return '<tr tabindex="0" class="execution-case-row" data-execution-case="'+escape(c.id)+'" data-judgement="'+status+'" aria-selected="'+Boolean(c.selected)+'" style="--depth:'+depth+'"><td><div class="scope-pick-line">'+box+'<span class="scope-pick-indent"></span><span class="folder-collapse-spacer"></span><span class="execution-case-name" data-no-translate>'+name+reminder+idle+'</span></div></td><td data-execution-time title="Duration">'+formatExecutionTime(executionElapsed(task,c))+'</td><td>'+result+'</td></tr>';
}
function selectExecutionRow(event){
 const selector='[data-execution-case],[data-execution-folder]';
 const row=event.target.closest(selector);
 const disclosure=row?.querySelector('button.execution-disclosure');
 const onArrow=disclosure?.contains(event.target);
 if(!row||!executionElementMatches(row))return;
 if(!onArrow&&event.target.closest('button,.retest-indicator')){
   if(event.type==='click'&&row.dataset.executionCase)syncExecutionPreview(context().task,row.dataset.executionCase);
   return;
 }
 // Let the label forward a click in its padding to the checkbox once.
 if(event.target.matches('.execution-case-check'))return;
 if(event.type==='keydown'&&(event.target.matches('input')||!['Enter',' '].includes(event.key)))return;
 event.preventDefault();
 const {task,plan}=context();
 if(!task)return;
 const toggle=folderDisclosureHit(row,event,disclosure);
 if(onArrow||toggle)event.stopImmediatePropagation();
 if(toggle){
   const id=row.dataset.executionFolder,collapsed=collapsedExecutionFolders(task);
   if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
   saveFolderExpansions();
 }
 if(toggle){
   syncExecutionControls();
   const current=$$('[data-execution-folder]',document.querySelector('.execution-case-table')).find(r=>r.dataset.executionFolder===row.dataset.executionFolder);
   current?.querySelector('.execution-disclosure')?.focus({preventScroll:true});
   return;
 }
 if(row.dataset.executionCase){
   syncExecutionPreview(task,row.dataset.executionCase);
   if(!event.target.matches('[data-execution-select]'))return;
 }
 if(!executionBusy())applyExecutionSelection(row,task,plan);
}
function applyExecutionSelection(row,task,plan){
 const {root,groups}=executionTree(task,plan),eligible=root.eligible;
 const folder=row.dataset.executionFolder,caseId=row.dataset.executionCase;
 const target=caseId?eligible.filter(c=>c.id===caseId):groups.get(folder).eligible;
 if(!target.length)return;
 const checked=!target.every(c=>c.selected);
 const changes=target.filter(c=>Boolean(c.selected)!==checked).map(c=>[c.id,checked]);
 if(changes.length)saveExecutionSelection(task,changes).catch(e=>toast(e.message,true));
 else syncExecutionControls();
}

document.addEventListener('click',selectExecutionRow,true);
document.addEventListener('keydown',selectExecutionRow,true);
let restoringExecutionRowFocus=false;
document.addEventListener('focusin',event=>{
 const row=event.target.closest('[data-execution-case]');
 // A wrapped title can move the checkbox between pointer down and up.
 // Pointer gestures preview on click. Keyboard focus previews immediately.
 if(!restoringExecutionRowFocus&&row&&!row.matches(':active')&&executionElementMatches(row))syncExecutionPreview(context().task,row.dataset.executionCase);
});
Object.assign(icons,{
 bell:'M18 8a6 6 0 0 0-12 0v5l-2 4h16l-2-4z M10 20h4',
 pin:'M6 3h12l-2 3v5l3 3v1H5v-1l3-3V6L6 3z M12 15v7',
 clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 folderOutline:'M2 7V6a2 2 0 0 1 2-2h5l2.5 3H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7ZM2 10h20',
 clearChecks:'M10 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-6M14 3l7 7m0-7-7 7',
 toggles:'M6 3h12a3.5 3.5 0 0 1 0 7H6a3.5 3.5 0 0 1 0-7ZM6 14h12a3.5 3.5 0 0 1 0 7H6a3.5 3.5 0 0 1 0-7ZM17 6.5a.75.75 0 1 0 1.5 0 .75.75 0 1 0-1.5 0M5.5 17.5a.75.75 0 1 0 1.5 0 .75.75 0 1 0-1.5 0',
 filter:'M3 5h18M6 12h12M10 19h4',
 down:'M6 9l6 6 6-6',
 tune:'M4 7h4m4 0h8M4 17h8m4 0h4M12.4 7a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0M16.4 17a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0',
 gear:'M10 3h4l.7 2.3 2 .95 2.3-.64 2 3.48-1.7 1.66v2.5L21 15l-2 3.45-2.3-.68-2 1L14 21h-4l-.7-2.23-2-1-2.3.68L3 15l1.7-1.75v-2.5L3 9l2-3.39 2.3.64 2-.95Z M15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0'
});
function executionSettings(plan){
 return '<button type="button" aria-label="Settings" popovertarget="execution-settings-menu">'+icon('toggles')+'Settings'+icon('down')+'</button>'+
   '<div id="execution-settings-menu" popover="auto" role="group" aria-label="Settings">'+
   button(icon('scope')+'Scope','execution-scope','',plan.locked?'disabled':'')+
   button(icon('connection')+'Connection','execution-connection')+
   button(icon('gear')+'DUT Config','execution-dut-config','','aria-haspopup="dialog"')+'</div>';
}
function executionControlsContent(project,plan,task,global=false){
 const busy=executionBusy(),filter=executionView().filters?.[task.id]||'all';
 const tree=executionTree(task,plan);
 const pane='<aside class="execution-log-pane" data-execution-task-id="'+escape(task.id)+'" aria-label="Test log">'+
   '<header><div class="execution-log-title"><h2 data-execution-log-case data-no-translate></h2>'+parameterButton('execution-parameters')+'</div>'+
   '<div class="execution-log-summary"><p class="execution-log-caption"><strong>'+icon('log')+'Test Log</strong> <span data-execution-log-notice></span><span data-execution-verdict data-no-translate></span></p>'+
   '<div class="execution-log-actions">'+button(icon('reportPreview')+'<span>Report</span>','execution-report-preview','','aria-label="Report" disabled aria-haspopup="dialog"')+
   '<button type="button" aria-label="Export Log" data-execution-export disabled>'+icon('logExport')+'<span>Export Log</span></button></div></div></header>'+
   '<div class="execution-log-body"><div class="execution-live-log" data-execution-live tabindex="0" aria-label="Test log events"><table aria-label="Time and event summary"><colgroup><col class="live-time"><col></colgroup><thead class="sr-only"><tr><th scope="col">Time</th><th scope="col">Event summary</th></tr></thead><tbody data-execution-events data-no-translate></tbody></table><p class="help" data-execution-live-empty></p></div>'+
   '<div data-execution-input></div><p class="execution-dialog-error" data-execution-log-error role="alert" hidden></p><button type="button" data-execution-log-retry hidden>Retry</button></div></aside>';
 return (global?'':'<div class="execution-task-header">'+executionSettings(plan)+'</div>')+
   '<div class="execution-monitor" role="group" aria-label="Task Results" data-execution-task-id="'+escape(task.id)+'"></div>'+
   '<div class="execution-evidence-layout"><div class="execution-toolbar" role="toolbar" aria-label="Task controls">'+
   '<div class="execution-commands"><label class="execution-filter">'+icon('filter')+'<select id="execution-filter" aria-label="Automation filter">'+[['all','All cases'],['automatic','Fully automatic'],['operator','Semi-automatic + Manual']].map(([v,l])=>'<option value="'+v+'" '+(filter===v?'selected':'')+'>'+l+'</option>').join('')+'</select>'+icon('down')+'</label>'+
   button(icon('clearChecks')+'<span>Clear<span class="execution-clear-detail"> selection</span></span>','execution-select-none','','aria-label="Clear selection"'+(busy?' disabled':''))+
   (!task.execution_phase&&task.execution_active&&!state.activeTask?button('Resume monitoring','resume'):'')+
   '<div class="execution-actions"><span data-execution-run-control>'+executionRunButton(task,tree)+'</span></div></div>'+
   '</div><div class="execution-case-scroll" tabindex="0" aria-label="Test Cases"><table class="case-list-tree execution-case-table scope-picker scope-list" aria-label="Test Cases"><colgroup><col><col class="execution-time-column"><col class="execution-result-column"></colgroup><tbody>'+executionRows(task,tree)+'</tbody></table></div>'+pane+'</div>';
}
function syncExecutionControls(){
 const task=context().task,body=$('.execution-case-table tbody');if(!task||!body)return;
 const focus=document.activeElement,caseId=focus?.closest('[data-execution-case]')?.dataset.executionCase,action=focus?.dataset.action,folder=focus?.dataset.path??focus?.closest('[data-execution-folder]')?.dataset.executionFolder;
 const tree=executionTree(task,context().plan);
 const markup=executionRows(task,tree);
 if(body._executionMarkup!==markup){
   body.innerHTML=markup;body._executionMarkup=markup;
   restoreMixedExecutionChecks(body);
 }
 executionMonitor(task);
 const scope=$('[data-action=execution-scope]');
 if(scope)scope.disabled=Boolean(context().plan.locked||task.execution_active);
 syncExecutionPreview(task);
 updateRunningLabel();
 if(!executionDialog&&caseId){
   const row=$$('[data-execution-case]',body).find(r=>r.dataset.executionCase===caseId);
   const target=focus?.matches('[data-execution-select]')?row?.querySelector('[data-execution-select]'):action?Array.from(row?.querySelectorAll('[data-action]')||[]).find(b=>b.dataset.action===action):row;
   restoringExecutionRowFocus=true;
   try{target?.focus({preventScroll:true});}finally{restoringExecutionRowFocus=false;}
 }
 if(!executionDialog&&folder!==undefined){const row=$$('[data-execution-folder]',body).find(r=>r.dataset.executionFolder===folder);(focus?.matches('[data-execution-select]')?row?.querySelector('[data-execution-select]'):action?row?.querySelector('[data-action=execution-folder]'):row)?.focus({preventScroll:true});}
 planCaseDialog?.syncLock?.();
 const toolbar=$('.execution-commands'),resume=toolbar?.querySelector('[data-action=resume]');
 if(!task.execution_phase&&task.execution_active&&!state.activeTask&&!resume)toolbar?.querySelector('.execution-actions').insertAdjacentHTML('beforebegin',button('Resume monitoring','resume'));
 else if(task.execution_phase||!task.execution_active||state.activeTask)resume?.remove();
 const runControl=$('[data-execution-run-control]');if(runControl){const markup=executionRunButton(task,tree);if(runControl._markup!==markup){const focused=runControl.contains(document.activeElement);runControl.innerHTML=markup;runControl._markup=markup;if(focused&&!executionDialog)runControl.querySelector('button')?.focus({preventScroll:true});}}
 $('[data-action=execution-select-none]',toolbar).disabled=executionBusy()||Boolean(state.executionSelectionBusy);
}
let executionSelectionQueue=Promise.resolve(),selectionRevision=0;
let batchSelectionSupported=true;
async function persistExecutionSelection(task,changes){
 if(batchSelectionSupported){
   try{
     await api('/api/tasks/'+encodeURIComponent(task.id)+'/selection','PATCH',{changes:Object.fromEntries(changes)});
     return;
   }catch(error){
     if(error.status!==405)throw error;
     batchSelectionSupported=false;
   }
 }
 for(const [id,selected] of changes){
   await api('/api/task_testcases/'+encodeURIComponent(task.id)+'/'+encodeURIComponent(id),'PATCH',{selected});
 }
}
async function saveExecutionSelection(task,changes){
 if(executionBusy())throw Error('Selection is locked while testing is active.');
 const values=new Map(changes);
 changes=task.testcases.filter(c=>values.has(c.id)&&Boolean(c.selected)!==values.get(c.id)).map(c=>[c.id,values.get(c.id)]);
 if(!changes.length)return;
 const revision=++selectionRevision;
 for(const c of task.testcases)if(values.has(c.id))c.selected=values.get(c.id);
 state.executionSelectionBusy=true;
 syncExecutionControls();
 const request=executionSelectionQueue.then(async()=>{
   try{
     await persistExecutionSelection(task,changes);
   }catch(error){
     const summary=await api('/api/tasks/'+encodeURIComponent(task.id)+'/summary');
     // Later queued gestures may depend on this write. Reconcile the full desired
     // selection when they run, including any partially saved legacy request.
     if(revision!==selectionRevision){
       const desired=new Map(task.testcases.map(c=>[c.id,Boolean(c.selected)]));
       const missing=summary.testcases.filter(c=>desired.has(c.id)&&desired.get(c.id)!==Boolean(c.selected));
       if(missing.length)await persistExecutionSelection(task,missing.map(c=>[c.id,desired.get(c.id)]));
     }else{
       const saved=new Map(summary.testcases.map(c=>[c.id,c.selected]));
       for(const c of task.testcases)if(saved.has(c.id))c.selected=saved.get(c.id);
     }
     throw error;
   }
 });
 executionSelectionQueue=request.catch(()=>{});
 try{await request;}finally{if(revision===selectionRevision){state.executionSelectionBusy=false;syncExecutionControls();}}
}
async function startExecutionCases(task,ids){
 if(executionBusy()||state.executionSelectionBusy)throw Error('Wait for the current operation to finish.');
 if(!ids.length)throw Error('Select at least one Test Case to run.');

 state.executionStarting=true;syncExecutionControls();
 try{
 const config=await api('/api/tasks/'+task.id+'/settings');if(!config.host)throw Error('Set this Task’s BMC URL in Connection before running.');
 let result;
 try{result=await api('/api/tasks/'+task.id+'/execution/start','POST',{testcase_ids:ids,...(state.serverExecution?{managed:true}:{})});}
 catch(error){if(error.details?.conflicts){resourceConflict(error.details.conflicts);return;}throw error;}
 executionView().inspecting=null;
 if(result.managed){
   executionPolledAt=0;
   if(context().task?.id===task.id){
     task.execution_active=true;task.execution_phase='Running';task.execution_id=result.execution_token;
     const snapshot=await readExecutionSnapshot(task);
     if(context().task===task)applyExecutionSnapshot(snapshot);
   }
 }else{
   task.execution_active=true;runTask(task.id,ids,result.execution_token).catch(e=>toast(e.message,true));
 }
 }finally{state.executionStarting=false;syncExecutionControls();}
}
let executionDialog=null;
function closeExecutionDialog(force=false){
 const d=executionDialog;if(!d)return true;
 if(!force&&(d.saving||d.dirty&&!window.confirm('Discard unsaved changes?')))return false;
 d.el.close();d.el.remove();executionDialog=null;if(d.opener?.isConnected)d.opener.focus({preventScroll:true});return true;
}
function scopeToolsMarkup(){
 return '<div class="scope-selection-tools"><button type="button" data-scope-select="all">All</button><span role="status"></span></div>';
}
function updateScopeTools(tools,selectedCount,eligibleCount,allSelected,locked){
 const toggle=tools.querySelector('[data-scope-select]');
 const clear=eligibleCount>0&&allSelected;
 toggle.dataset.scopeSelect=clear?'none':'all';
 toggle.textContent=clear?'Clear':'All';
 toggle.disabled=locked||eligibleCount===0;
 tools.querySelector('[role=status]').textContent=selectedCount+' selected';
}
function bindExecutionScope(d,plan,task){
 const body=d.el.querySelector('tbody'),initial=new Set(task.testcases.map(c=>c.id));
 body.closest('table').classList.add('scope-picker');
 const selected=d.included=new Set(initial),collapsed=new Set(),groups=new Map();
 const tools=d.el.querySelector('.scope-selection-tools');
 const locked=()=>Boolean(plan.locked||task.execution_active);
 const indent='<span class="scope-pick-indent"></span>';
 function branch(id,name,depth){
   const ids=[];
   const contents=planTreeChildren(plan,id||null,f=>{
     const rows=branch(f.id,f.name,depth+1);
     for(const caseId of groups.get(f.id))ids.push(caseId);
     return rows;
   },c=>{
     const retired=c.script_kind!=='single';
     if(!retired)ids.push(c.id);
     return '<tr data-case="'+escape(c.id)+'" aria-disabled="'+retired+'" style="--depth:'+(depth+1)+'"><td><div class="scope-pick-line"><input type="checkbox" aria-label="Include '+escape(c.tc_name)+'" '+(retired?'data-retired disabled':'')+'>'+indent+'<span class="folder-collapse-spacer"></span><span class="execution-case-name">'+planCaseLabel(c)+'</span></div></td></tr>';
   });
   groups.set(id,ids);
   const expanded=!collapsed.has(id);
   const toggle=contents?'<button type="button" data-expand aria-label="Toggle '+escape(name)+'" aria-expanded="'+expanded+'">'+caseFolderTriangle+'</button>':'<span class="folder-collapse-spacer"></span>';
   const label=planFolderLabel(name,id===''?plan.testcases.length:undefined);
   return '<tr data-folder="'+escape(id)+'" style="--depth:'+depth+'"><td><div class="scope-pick-line"><input type="checkbox" aria-label="Include folder '+escape(name)+'">'+indent+toggle+'<span class="execution-folder-name">'+label+'</span></div></td></tr>'+(expanded?contents:'');
 }
 function update(){
   const readOnly=d.saving||d.scopeSaved||locked();
   for(const row of body.rows){
     const box=row.querySelector('input'),folder=row.dataset.folder;
     if(folder===undefined)box.checked=selected.has(row.dataset.case);
     else updateFolderCheck(box,groups.get(folder),id=>selected.has(id));
     box.disabled=readOnly||box.hasAttribute('data-retired')||(folder!==undefined&&!groups.get(folder).length);
   }
   const eligible=groups.get('');
   updateScopeTools(tools,selected.size,eligible.length,eligible.every(id=>selected.has(id)),readOnly);
   d.el.querySelector('[type=submit]').disabled=d.saving||(!d.scopeSaved&&locked());
   d.dirty=!d.scopeSaved&&(selected.size!==initial.size||[...selected].some(id=>!initial.has(id)));
 }
 function render(){body.innerHTML=branch('',plan.name,0);update();}
 body.addEventListener('click',event=>{
   const row=event.target.closest('tr');if(!row||!body.contains(row))return;
   const folder=row.dataset.folder,toggle=row.querySelector('[data-expand]');
   if(folderDisclosureHit(row,event,toggle)){
     if(toggle){
       if(collapsed.has(folder))collapsed.delete(folder);else collapsed.add(folder);
       render();Array.from(body.rows).find(r=>r.dataset.folder===folder)?.querySelector('button').focus({preventScroll:true});
     }
     return;
   }
   const box=row.querySelector('input');
   if(box.disabled)return;
   const checked=event.target===box?box.checked:!box.checked;
   const ids=folder===undefined?[row.dataset.case]:groups.get(folder);
   for(const id of ids)if(checked)selected.add(id);else selected.delete(id);
   update();
 });
 tools.querySelector('[data-scope-select]').onclick=()=>{
   if(d.saving||d.scopeSaved||locked())return;
   const all=tools.querySelector('[data-scope-select]').dataset.scopeSelect==='all';
   for(const id of groups.get(''))if(all)selected.add(id);else selected.delete(id);
   update();
 };
 d.refreshScope=update;
 render();
}
async function saveExecutionScope(d){
 const {plan,task}=context();
 if(task?.id!==d.taskId)throw Error('The selected Task has changed.');
 if(!d.scopeSaved){
   if(plan.locked||task.execution_active)throw Error('Scope is locked during execution.');
   const ids=plan.testcases.filter(c=>d.included.has(c.id)).map(c=>c.id);
   if(task.testcases.some(c=>!ids.includes(c.id))&&!window.confirm('Remove these cases from the Task? Their current results and logs will be removed.'))return false;
   await api('/api/tasks/'+d.taskId+'/testcases/import','POST',{testcases:ids});
   d.scopeSaved=true;
   d.dirty=false;
 }
 // Keep the modal and the original Settings trigger until the new scope is ready.
 const snapshot=await readExecutionSnapshot(task);
 if(executionDialog!==d||context().task?.id!==d.taskId)return false;
 applyExecutionSnapshot(snapshot);
 return true;
}
async function openExecutionDialog(kind,caseId,opener){
 if(!closeExecutionDialog())return;
 ReportPreview.close();
 const {project,plan,task}=context();if(!task)return;
 const tc=task.testcases.find(c=>c.id===caseId);
 if(caseId&&!tc)throw Error('Test Case is no longer in this Task.');
 if(kind==='parameters')return openPlanCaseDialog(plan,caseId,false,opener);
 const titles={scope:'Scope',connection:'Connection',annotation:'Result Annotation'};
 const el=document.createElement('dialog');el.className='execution-dialog';el.dataset.kind=kind;el.setAttribute('aria-labelledby','execution-dialog-title');
 const d={el,kind,taskId:task.id,planId:plan.id,caseId,dirty:false,saving:false,opener};executionDialog=d;
 el.innerHTML='<header class="execution-dialog-header"><div><h2 id="execution-dialog-title">'+titles[kind]+'</h2><p class="help" data-no-translate>'+escape(task.name+(tc?' / '+tc.tc_name:''))+'</p></div></header><div class="execution-dialog-body">Loading…</div><p class="execution-dialog-error" role="alert"></p><footer class="dialog-commands"><button type="button" data-execution-close>Cancel</button></footer>';
 document.body.append(el);el.showModal();el.querySelector('[data-execution-close]').onclick=()=>closeExecutionDialog();el.addEventListener('cancel',e=>{e.preventDefault();closeExecutionDialog();});
 el.addEventListener('input',e=>{e.stopPropagation();d.dirty=true;});
 el.addEventListener('change',e=>e.stopPropagation());
 el.addEventListener('submit',async e=>{
 e.preventDefault();e.stopPropagation();if(d.saving)return;
 const form=e.target,values=Object.fromEntries(new FormData(form));d.saving=true;e.submitter?.setAttribute('aria-busy','true');el.querySelector('.execution-dialog-error').textContent='';el.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{
 if(kind==='scope'){
   d.refreshScope();
   if(!await saveExecutionScope(d))return;
 }
 else if(kind==='annotation'){await api('/api/tasks/'+d.taskId+'/testcases/'+d.caseId+'/status','PATCH',{status:values.status,reason:values.reason});await api('/api/task_tc/annotate','POST',{task_id:d.taskId,testcase_id:d.caseId,bug_id:values.bug_id});}
 d.dirty=false;closeExecutionDialog(true);
 if(kind!=='scope')await refresh();
 toast('Saved.');
 }catch(error){
   if(d.scopeSaved){
     el.querySelector('[type=submit]').textContent='Retry refresh';
     el.querySelector('[data-execution-close]').textContent='Close';
   }
   el.querySelector('.execution-dialog-error').textContent=d.scopeSaved?'Scope saved. Unable to refresh the Task. '+error.message:error.message;
 }
 finally{d.saving=false;e.submitter?.removeAttribute('aria-busy');if(el.isConnected){el.querySelectorAll('button').forEach(b=>b.disabled=false);d.refreshScope?.();}}
 });
 try{
 let html='';
 if(kind==='scope')html='<form>'+scopeToolsMarkup()+'<div class="scope-tree-scroll"><table class="scope-list case-list-tree execution-scope-tree" aria-label="Directory / Test Case"><tbody></tbody></table></div><div class="form-actions"><button type="submit" class="primary">Save</button></div></form>';
 if(kind==='annotation')html=(tc.manual_override?'<p class="help">'+escape([tc.manual_override.case_name,tc.manual_override.reason].filter(Boolean).join(' · '))+'</p>':'')+'<form><fieldset '+(task.execution_active?'disabled':'')+'><div class="fields"><label class="field"><span>Status</span><select name="status">'+[['TBD','NR'],['Passed','PASS'],['C-PASS','C-PASS'],['Failed','FAIL'],['Block','Block']].map(([v,l])=>'<option value="'+v+'" '+(tc.status===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="field"><span>Reason / Note for C-PASS</span><input name="reason" required></label><label class="field"><span>Bug ID</span><input name="bug_id" value="'+escape(tc.bug_id)+'"></label></div><div class="form-actions"><button type="submit" class="primary">Save</button></div></fieldset></form>';
 if(executionDialog!==d)return;el.querySelector('.execution-dialog-body').innerHTML=html;
 const form=el.querySelector('.execution-dialog-body form'),submit=form?.querySelector('[type=submit]');
 if(submit){
   form.id='execution-dialog-form';submit.setAttribute('form',form.id);
   submit.disabled=Boolean(submit.closest('fieldset:disabled'));
   const row=submit.parentElement;el.querySelector('footer').prepend(submit);row.remove();
 }
 if(kind==='scope')bindExecutionScope(d,plan,task);
 updateExecutionLog();
 }catch(error){if(el.isConnected)el.querySelector('.execution-dialog-error').textContent=error.message;}
}
window.addEventListener('beforeunload',event=>{if(executionDialog?.dirty||executionDialog?.saving){event.preventDefault();event.returnValue='';}});
// Bound DOM work independently of the complete evidence retained for Export.
const previewEventLimit=100;
let executionLogUpdateTimer=null,executionLogPreview=null;
function syncExecutionPreview(task,requested){
 const pane=$('.execution-log-pane');
 if(!pane||!task||pane.dataset.executionTaskId!==task.id){
   executionLogPreview?.request?.abort();executionLogPreview?.observer?.source.close();executionLogPreview=null;return;
 }
 const view=executionView(),rows=$$('[data-execution-case]',$('.execution-case-table'));
 const cases=new Map(task.testcases.map(c=>[c.id,c]));
 const visible=rows.map(r=>cases.get(r.dataset.executionCase)).filter(Boolean);
 const active=task.execution_active||state.activeTask===task.id;
 if(!active||requested&&cases.get(requested)?.status==='Running')view.inspecting=null;
 const following=active&&view.inspecting!==task.id;
 let tc;
 if(following){
   tc=task.testcases.find(c=>c.id===task.current_case_id)||task.testcases.find(c=>c.status==='Running');
   if(!cases.get(view.cases[task.id])?.selected)delete view.cases[task.id];
 }else{
   const preferred=requested||view.cases[task.id];
   tc=visible.find(c=>c.id===preferred)||visible.find(c=>c.selected);
   if(tc)view.cases[task.id]=tc.id;
 }
 const caseId=tc?.id;
 for(const row of rows){
   if(row.dataset.executionCase===caseId)row.setAttribute('aria-current','true');
   else row.removeAttribute('aria-current');
 }
 const reveal=following&&caseId&&executionLogPreview?.runningId!==caseId;
 if(reveal)rows.find(row=>row.dataset.executionCase===caseId)?.scrollIntoView({block:'nearest',inline:'nearest'});
 const report=pane.querySelector('[data-action=execution-report-preview]');
 report.disabled=!tc;report.dataset.id=caseId||'';
 report.title=tc?'Report preview: '+tc.tc_name:'Select a Test Case to preview its report';
 const parameters=pane.querySelector('.case-parameters');
 const planCase=tc&&context().plan?.testcases.find(c=>c.id===caseId);
 parameters.dataset.id=caseId||'';
 parameters.hidden=!(planCase?.script_kind==='single'&&planCase.parameter_count>0);
 if(executionLogPreview?.el!==pane||executionLogPreview.caseId!==caseId){
   executionLogPreview?.request?.abort();
   executionLogPreview?.observer?.source.close();
   executionLogPreview={el:pane,taskId:task.id,caseId};
   const d=executionLogPreview;
   pane.querySelector('[data-execution-log-retry]').onclick=()=>{if(d===executionLogPreview&&d.key&&!d.request){void loadExecutionLog(d,d.key);updateExecutionLog();}};
   pane.querySelector('[data-execution-log-error]').hidden=true;
   pane.querySelector('[data-execution-log-retry]').hidden=true;
   pane.querySelector('[data-execution-input]').replaceChildren();
   const out=pane.querySelector('[data-execution-live]');
   out.scrollTop=0;out.scrollLeft=0;
 }
 const name=pane.querySelector('[data-execution-log-case]');
 const verdict=pane.querySelector('[data-execution-verdict]');
 verdict.textContent=tc?(executionStatuses[tc.status]||'NR'):'';
 verdict.dataset.executionVerdict=tc?.status||'';
 executionLogPreview.runningId=following?caseId:null;
 const {base,suffix,full}=tc?executionCaseName(tc):{base:'',full:''};
 if(name.textContent!==full){
   name.textContent=base;
   if(suffix){
     const tail=document.createElement('span');
     tail.className='execution-preview-suffix';
     tail.textContent=' - '+suffix;
     name.append(tail);
   }
 }
 updateExecutionLog();
}
async function loadExecutionLog(d,key){
 const request=new AbortController();
 d.request?.abort();d.request=request;d.key=key;
 const error=d.el.querySelector('[data-execution-log-error]');
 const retry=d.el.querySelector('[data-execution-log-retry]');
 error.hidden=true;retry.hidden=true;
 try{
   const data=await api('/api/tasks/'+encodeURIComponent(d.taskId)+'/testcases/'+encodeURIComponent(d.caseId)+'/logs?text_only=1','GET',undefined,request.signal);
   if(executionLogPreview!==d||d.request!==request)return;
   d.savedLog=newExecutionLog(data.log_text||'');
 }catch(e){
   if(request.signal.aborted||executionLogPreview!==d)return;
   error.textContent='Could not load the test log. '+e.message;error.hidden=false;retry.hidden=false;
 }finally{
   if(executionLogPreview===d&&d.request===request){
     d.request=null;updateExecutionLog();
   }
 }
}
function scheduleExecutionLogUpdate(){
 if(executionLogUpdateTimer!==null)return;
 executionLogUpdateTimer=setTimeout(()=>{executionLogUpdateTimer=null;updateExecutionLog();},100);
}
function newExecutionLog(raw=''){
 const events=ExecutionLogEvents.createStream();
 if(raw)events.append(raw);
 return {raw,events,revision:0};
}
function appendLiveLog(log,msg){
 let chunk=msg.text||msg.error?(msg.text||msg.error)+'\n':'';
 if(msg.type==='case_done')chunk+='Test Case: '+msg.result+'\n';
 if(!chunk)return;
 log.raw+=chunk;
 log.events.append(chunk);
 log.revision++;
}
function observeExecutionLog(d,session){
 if(d.observer&&d.observer.session===session)return d.observer.log;
 d.observer?.source.close();
 d.observer=null;
 if(!session)return null;
 const source=new EventSource('/api/stream/'+encodeURIComponent(session));
 const observer={session,source,log:newExecutionLog()};
 d.observer=observer;
 source.onmessage=event=>{
   if(d!==executionLogPreview||d.observer!==observer)return;
   const msg=JSON.parse(event.data);
   if(msg.type==='end'){source.close();executionPolledAt=0;return;}
   if(msg.type==='heartbeat')return;
   appendLiveLog(observer.log,msg);
   scheduleExecutionLogUpdate();
 };
 // The server replays this session from the beginning on each connection.
 source.onopen=()=>{observer.log=newExecutionLog();scheduleExecutionLogUpdate();};
 return observer.log;
}
async function loadPreviewOrigin(pane,taskId){
 // A missing connection still allows all HTTP events to be displayed with full URLs.
 pane.previewOriginRequested=true;
 let origin;
 try{
   const config=await api('/api/tasks/'+encodeURIComponent(taskId)+'/settings');
   origin=new URL(config.host).origin;
 }catch{return;}
 if(pane.isConnected&&pane.dataset.executionTaskId===taskId){
   pane.previewOrigin=origin;updateExecutionLog();
 }
}
function renderExecutionEvents(d,log,placeholder,origin,live){
 const panel=d.el.querySelector('[data-execution-live]');
 if(d.renderedLog===log&&d.renderedRevision===log?.revision&&d.placeholder===placeholder&&d.renderedOrigin===origin&&d.renderedLive===live)return;
 const atEnd=panel.scrollTop+panel.clientHeight>=panel.scrollHeight-30;
 const events=log?.events.recent(previewEventLimit+1,origin)||[];
 const truncated=events.length>previewEventLimit;
 if(truncated)events.shift();
 const count=events.length;
 const notice=truncated?'Latest '+previewEventLimit+' events':count?count+(count===1?' event':' events'):'';
 d.el.querySelector('[data-execution-log-notice]').textContent=live?'Live':notice;
 d.renderedLive=live;
 if(!d.el.previewOriginRequested&&events.some(event=>event.kind==='HTTP'))void loadPreviewOrigin(d.el,d.taskId);
 d.renderedOrigin=origin;
 d.renderedLog=log;d.renderedRevision=log?.revision;d.placeholder=placeholder;
 const rows=events.map(event=>{
   const time=String(event.time||''),stamp=time?TaipeiTime.format(time.replace(',', '.')):'—';
   const clock=stamp==='—'?(time.match(/^\d{2}:\d{2}:\d{2}/)?.[0]||'—'):stamp.slice(-8);
   const message=String(event.message||'');
   const summary=message.length>512?message.slice(0,511)+'…':message;
   // Print output arrives as raw text live and as INFO in a saved log.
   const marker=(event.kind==='Raw'||event.kind==='Info')&&/^(?:\[(WARNING|ERROR)\]|(WARNING|ERROR):)(?:\s|$)/.exec(message);
   const level=event.level||marker?.[1]||marker?.[2]||'';
   const label=event.status||event.level;
   const prefix=label&&label!==summary?'<span class="live-result">'+escape(label)+'</span> ':'';
   return '<tr data-kind="'+escape(event.kind)+'" data-result="'+escape(event.status)+'" data-level="'+escape(level)+'"><td title="'+escape(time)+'">'+clock+'</td><td>'+prefix+escape(summary)+'</td></tr>';
 });
 panel.querySelector('tbody').innerHTML=rows.join('');
 const empty=panel.querySelector('[data-execution-live-empty]');
 empty.hidden=rows.length>0||!placeholder;
 if(!rows.length)empty.textContent=placeholder;
 if(atEnd)panel.scrollTop=panel.scrollHeight;
}
function updateExecutionLog(){
 if(executionLogUpdateTimer!==null){clearTimeout(executionLogUpdateTimer);executionLogUpdateTimer=null;}
 const toolbar=$('.execution-commands'),task=context().task;
 if(toolbar){
   let response=toolbar.querySelector('[data-action="execution-response"]');
   if(task?.prompt_id||state.prompt&&state.activeTask===task?.id){
     if(!response){response=document.createElement('button');response.type='button';response.dataset.action='execution-response';response.textContent='Response required';response.className='primary';toolbar.querySelector('.execution-actions').before(response);}
   }else response?.remove();
 }
 const d=executionLogPreview;
 if(!d?.el.isConnected||!task||d.taskId!==task.id)return;
 const tc=task.testcases.find(c=>c.id===d.caseId);
 const live=tc?.status==='Running';
 const owner=live&&streamActivity?.taskId===task.id&&streamActivity.caseId===d.caseId;
 const observedSession=live&&state.activeTask!==task.id&&task.activity?.case_id===d.caseId?task.activity.session_id:null;
 const observed=observeExecutionLog(d,observedSession);
 const liveLog=owner?streamActivity.log:observed;
 if(live){
   d.request?.abort();d.request=null;d.key=null;d.savedLog=null;
   d.el.querySelector('[data-execution-log-error]').hidden=true;
   d.el.querySelector('[data-execution-log-retry]').hidden=true;
 }else if(tc){
   const key=JSON.stringify([tc.status,tc.executed_at,tc.duration_ms,tc.result_updated_at]);
   if(d.key!==key){d.savedLog=null;void loadExecutionLog(d,key);}
 }
 const log=live?liveLog:d.savedLog;
 let placeholder='No test log available.';
 if(!tc)placeholder=task.execution_active||state.activeTask===task.id?'Waiting for a running Test Case…':'Select a Test Case to view its log.';
 else if(live)placeholder='Waiting for test output…';
 else if(d.request)placeholder='Loading test log…';
 const origin=tc?.retest_reasons?.includes('Connection Modified')&&!live?null:d.el.previewOrigin||null;
 if(!d.el.querySelector('[data-execution-log-error]').hidden)placeholder='';
 renderExecutionEvents(d,log,placeholder,origin,live);
 const exportButton=d.el.querySelector('[data-execution-export]');
 exportButton.title=live?'Export log so far':'Export full log';
 exportButton.disabled=!log?.raw||Boolean(d.request);
 exportButton.onclick=()=>{
   if(executionLogPreview!==d||!tc||!executionElementMatches(d.el))return;
   const safe=value=>String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'').slice(0,80);
   const evidence=log?.raw;
   if(!evidence)return;
   const name=safe(task.name)+'__'+safe(tc.tc_name)+'__test.html';
   download(name,ExecutionLogHtml.build({taskName:task.name,caseName:tc.tc_name,raw:evidence}),'text/html;charset=utf-8');
 };
 const slot=d.el.querySelector('[data-execution-input]');
 let prompt=owner?state.prompt:null;
 if(task.prompt_id&&task.current_case_id===d.caseId&&task.activity?.session_id){
   if(d.prompt?.id!==task.prompt_id)d.prompt={id:task.prompt_id,session:task.activity.session_id,text:task.input_prompt};
   prompt=d.prompt;
 }
 if(prompt&&slot.firstElementChild?.executionPrompt!==prompt){slot.innerHTML=inputForm(prompt.session,prompt.text);slot.firstElementChild.executionPrompt=prompt;}
 if(!prompt&&slot.firstChild)slot.replaceChildren();
}
async function readExecutionSnapshot(task){
 const [summary,result,workspace]=await Promise.all([
   api('/api/tasks/'+task.id+'/summary'),api('/api/tasks'),
   task.execution_active?null:api('/api/projects')
 ]);
 if(summary.id!==task.id)throw Error('Task response does not match the selected Task.');
 return {summary,available:result.tasks.filter(t=>t.task_type==='Test'),workspace};
}
function applyExecutionSnapshot({summary,available,workspace}){
 if(workspace)state.projects=workspace.projects;
 const view=executionView();
 view.available=available;
 if(state.route[4]==='task')Object.assign(context().task,summary);
 else view.task=summary;
 refreshExecutionPeers();
 syncExecutionControls();
}
let executionPolling=false,executionPolledAt=0,executionPolledTask=null;
setInterval(async()=>{
 if(executionPolling||!$('#execution-panel')||state.executionSelectionBusy||state.executionStarting||executionDialog?.saving)return;
 const task=context().task;if(!task)return;
 const interval=state.serverExecution?2000:document.hidden?30000:executionBusy()?2000:15000;
 if(executionPolledTask===task.id&&Date.now()-executionPolledAt<interval)return;
 const revision=selectionRevision;
 executionPolling=true;executionPolledAt=Date.now();executionPolledTask=task.id;
 try{
   const snapshot=await readExecutionSnapshot(task);
   // A completed Scope save can replace this Task even when its ID stays the same.
   if(context().task!==task||executionDialog?.saving||revision!==selectionRevision||state.executionSelectionBusy||state.executionStarting)return;
   applyExecutionSnapshot(snapshot);
 }
 catch(error){
   if(state.serverExecution&&(!error.status||error.status>=500))executionConnectivity(false);
   if(executionDialog&&!executionDialog.saving&&context().task===task)executionDialog.el.querySelector('.execution-dialog-error').textContent=error.message;
 }
 finally{executionPolling=false;}
},2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)executionPolledAt=0;});

function repositoryCheck(kind,id){return `<input type="checkbox" class="repository-batch-check" data-kind="${kind}" data-id="${escape(id)}" aria-label="Select ${kind}" ${state.repositorySelection?.has(kind+':'+id)?'checked':''}>`;}
function repositorySelectionData(){const folders=[],cases=[];for(const value of state.repositorySelection||[]){const [kind,id]=value.split(':');(kind==='folder'?folders:cases).push(id);}return {folder_ids:folders,case_ids:cases};}
function folderAction(label,action,id,kind=''){return button(icon(action==='new-repository-case'?'plus':action==='new-repository-folder'?'folderPlus':action==='resort-repository-folder'?'sort':'trash'),action,'small-button icon-button '+kind,`data-id="${escape(id)}" aria-label="${label}" title="${label}"`);}
function selectedRepositoryFolder(){return state.repositoryFolders.find(f=>f.id===state.repositoryFolder)||state.repositoryFolders.find(f=>f.is_root);}
function updateCreateFolderControls(form){
 const pending=Boolean(state.repositoryCreatingFolder);
 form.elements.name.readOnly=pending;
 form.querySelector('[data-action=cancel-repository-folder]').disabled=pending;
 form.querySelector('[type=submit]').disabled=pending||!form.elements.name.value.trim();
}
function repositoryFolderOptions(selected) {
 return (state.repositoryFolders||[]).map(f=>`<option value="${escape(f.id)}" ${selected===f.id?'selected':''}>${escape(f.folder_path)}</option>`).join('');
}
function repoIcon(label,action,glyph,extra=''){
 return executionIconButton(label,action,glyph,glyph==='trash'?'danger':'',extra);
}
function repositoryTools(){
 const dialog='aria-haspopup="dialog"';
 const bar=caseCommandBar('repository-command-bar',[
   commandGroup('Organize',[
     button('New Folder','repo-folder','',dialog),
     button('Rename Folder','repo-rename','',dialog),
     button('Sort','repo-sort'),
     button('Delete','repo-delete','danger',dialog)
   ]),
   commandGroup('Test Case',[
     button('Add Test Case','repo-import'),
     button('Replace Test Case','repo-replace','',dialog)
   ]),
   commandGroup('Version & View',previewCommands('repo-show-preview','repository-preview')),
   commandGroup('History',[
     button('Repository Activity Log','repo-history','',dialog),
     button('Case History','view-standard-history','',dialog+' disabled')
   ])
 ]);
 return `<div class="repository-page-controls actions repository-tools">${caseSearch('repository-search',state.repoSearch)}${bar}</div>`;
}
function repoRows(){return Array.from(document.querySelectorAll('#repository-table tr[data-folder-node],#repository-table tr[data-repository-id]'));}
function repoKey(row){return row.dataset.repositoryId?'case:'+row.dataset.repositoryId:'folder:'+row.dataset.folderNode;}
function canDeleteRepoSelection(rows=repoRows()){
 const selected=state.repositorySelection,root=state.repositoryFolders.find(f=>f.is_root);
 return Boolean(selected?.size)&&!selected.has('folder:'+root?.id)&&selectionMatchesList(state.repoSearch,rows,selected,repoKey);
}
function refreshRepoSelection(){
 const selected=state.repositorySelection??=new Set(),rows=repoRows();
 const included=folderSelectionContents(selected,state.repositoryFolders,state.repository);
 for(const key of included)selected.delete(key);
 highlightTreeSelection(rows,repoKey,selected,included);
 const {case_ids,folder_ids}=repositorySelectionData();
 const search=$('#repository-search');
 const awaitingSelection=!selected.size&&(search?.dataset.searchStarted==='true'||Boolean(search?.value.trim()));
 const root=state.repositoryFolders.find(f=>f.is_root)?.id;
 for(const [action,disabled] of Object.entries({'repo-folder':selected.size>1,'repo-import':selected.size>1,'repo-delete':!canDeleteRepoSelection(rows),'repo-replace':!state.repository.length||(selected.size>0&&!case_ids.length&&![...included].some(key=>key.startsWith('case:'))),'repo-rename':folder_ids.length!==1||selected.size!==1||folder_ids.includes(root),'repo-sort':selected.size>1||case_ids.length>0})){
  const control=document.querySelector(`[data-action="${action}"]`);if(control)control.disabled=awaitingSelection||disabled;
 }
 const pane=document.getElementById('repository-preview');
 if(pane){
  const visible=rows.filter(row=>row.dataset.repositoryId&&!row.hidden);
  const candidates=selected.size?visible.filter(row=>selected.has(repoKey(row))):visible;
  const target=(selected.size&&candidates.find(row=>row.dataset.repositoryId===state.repositoryPreviewId))||candidates[0];
  for(const row of rows)row.classList.toggle('case-preview-current',row===target);
  refreshRepositoryPreview(pane,target?.dataset.repositoryId,awaitingSelection);
 }
}
function selectRowRange(selected,key,keys,anchor,event){
 const start=keys.indexOf(anchor),end=keys.indexOf(key);
 if(event.shiftKey&&start>=0){
  if(!event.ctrlKey&&!event.metaKey)selected.clear();
  keys.slice(Math.min(start,end),Math.max(start,end)+1).forEach(k=>selected.add(k));
 }else{
  if(event.ctrlKey||event.metaKey){if(selected.has(key))selected.delete(key);else selected.add(key);}
  else{selected.clear();selected.add(key);}
  return key;
 }
 return anchor;
}
function selectCaseTreeRow(selected,key,keys,anchor,event,rootKey){
 if(key===rootKey){
  selected.clear();
  selected.add(key);
  return key;
 }
 const nextAnchor=selectRowRange(selected,key,keys,anchor,event);
 selected.delete(rootKey);
 return nextAnchor;
}
function selectRepoRow(row,event){
 const selected=state.repositorySelection??=new Set(),key=repoKey(row);
 const root=state.repositoryFolders.find(folder=>folder.is_root);
 state.repoAnchor=selectCaseTreeRow(selected,key,repoRows().filter(r=>!r.hidden).map(repoKey),state.repoAnchor,event,'folder:'+root.id);
 state.repositoryFolder=row.dataset.folderNode||state.repository.find(c=>c.id===row.dataset.repositoryId)?.folder_id;
 refreshRepoSelection();row.focus({preventScroll:true});
}
function repoDialog(title,body,footer='',bottomCancel=false){
 const dialog=document.createElement('dialog');dialog.className='repo-operation';dialog.setAttribute('aria-label',title);
 if(footer){
  dialog.classList.add('repo-footer-dialog');
  dialog.innerHTML=`<h2>${escape(title)}</h2>${body}<p class="plan-create-error" role="alert"></p><div class="actions dialog-commands">${footer}</div>`;
 }else{
  dialog.classList.add('repo-view-dialog');
  dialog.innerHTML=`<header><h2>${escape(title)}</h2></header><div class="repo-view-content">${body}</div><p role="alert"></p>`;
  dialog.insertAdjacentHTML('beforeend','<div class="actions plan-parameter-actions dialog-commands">'+button(bottomCancel?'Cancel':'Close','repo-close')+'</div>');
 }
 document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.querySelector('[data-action=repo-close]').onclick=event=>{
   event.stopPropagation();
   dialog.close();
 };
 dialog.showModal();return dialog;
}
let planCaseDialog=null;
async function openPlanCaseDialog(plan,id,source,executionOpener=null){
 const ref=planCaseReference(plan,id);
 const action=source?'plan-case-source':'plan-case-parameters';
 const opener=executionOpener || document.querySelector(`#plan-step-preview [data-action="${action}"][data-id="${CSS.escape(id)}"]`) || document.querySelector(`[data-plan-case="${CSS.escape(id)}"]`);
 const dialog=repoDialog((source?'View Python source':'Parameters')+' · '+ref.name,'<p role="status">Loading…</p>','',!source);
 const body=dialog.querySelector('.repo-view-content'),error=dialog.querySelector('[role=alert]');
 const close=dialog.querySelector('[data-action=repo-close]');
 let dirty=false,saving=false;
 function finish(){
   // Hash navigation can run before the browser dispatches the dialog's close event.
   if(planCaseDialog?.requestClose===requestClose)planCaseDialog=null;
   window.removeEventListener('beforeunload',protect);
   dialog.close();
   if(opener?.isConnected)opener.focus({preventScroll:true});
 }
 function requestClose(){
   if(saving||(dirty&&!window.confirm('Discard unsaved parameter changes?')))return false;
   finish();return true;
 }
 planCaseDialog={requestClose};
 function protect(event){if(dirty||saving){event.preventDefault();event.returnValue='';}}
 window.addEventListener('beforeunload',protect);
 dialog.addEventListener('close',()=>{
   window.removeEventListener('beforeunload',protect);
   if(planCaseDialog?.requestClose===requestClose)planCaseDialog=null;
 },{once:true});
 close.onclick=requestClose;
 dialog.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
 dialog.addEventListener('click',event=>event.stopPropagation());
 const url='/api/plans/'+encodeURIComponent(plan.id)+'/testcases/'+encodeURIComponent(id)+'/definition';
 try{
   const snapshot=executionOpener&&context().task?.snapshot_parameters?.[id];
   const def=snapshot?{metadata:{parameters:snapshot.parameters},settings:snapshot.settings,editing_locked:true}:await api(url);
   if(!dialog.open)return;
   if(source){body.innerHTML='<pre class="case-source-code" data-no-translate>'+escape(def.source)+'</pre>';return;}
   const locked=def.editing_locked;
   dialog.classList.add('plan-parameters-dialog','parameters-dialog');
   body.innerHTML='<p class="notice info" hidden>Parameters are read-only while testing is active.</p><form id="plan-dialog-parameters"><fieldset><div class="fields">'+(parameterFields(def.metadata,def.settings,locked)||'<p>No editable parameters.</p>')+'</div></fieldset></form>';
   const form=body.querySelector('form');
   dialog.querySelector('.plan-parameter-actions').insertAdjacentHTML('afterbegin','<button class="primary" type="submit" form="plan-dialog-parameters">Save</button>');
   const save=dialog.querySelector('[type=submit]'),cancel=dialog.querySelector('.plan-parameter-actions [type=button]');
   save.title='Applies to all Tasks using this case in '+plan.name;
   const fields=form.querySelector('fieldset');
   function syncLock(){
     save.setAttribute('aria-busy',String(saving));
     const readOnly=Boolean(def.editing_locked||(executionOpener&&executionBusy()));
     body.querySelector('.notice').hidden=!readOnly;
     save.disabled=fields.disabled=saving||readOnly;
   }
   planCaseDialog.syncLock=syncLock;
   syncLock();cancel.onclick=requestClose;
   for(const type of ['input','change'])form.addEventListener(type,event=>{event.stopPropagation();dirty=true;});
   form.onsubmit=async event=>{
     event.preventDefault();event.stopPropagation();
     if(saving||save.disabled)return;
     const settings=currentSettings(form,def.metadata);
     saving=true;save.disabled=close.disabled=cancel.disabled=fields.disabled=true;error.textContent='';
     try{
       if(executionOpener){
         const activity=await api('/api/tasks');
         if(activity.tasks.some(t=>t.execution_active&&(!state.serverExecution||t.id===context().task?.id))||executionBusy())throw Error('Parameters are locked while testing is active.');
       }
       await api(url,'PUT',{source:def.source,settings,settings_revision:def.settings_revision});
       dirty=false;
       finish();toast('Parameters saved.');
       await refresh(Boolean(executionOpener));
     }catch(e){if(dialog.open)error.textContent=e.message;else toast(e.message,true);if(e.status===423)def.editing_locked=true;}
     finally{saving=false;close.disabled=cancel.disabled=false;syncLock();}
   };
 }catch(e){body.textContent='';error.textContent=e.message;}
}
function planOperationDialog(title, body, label, actionClass, save, afterRefresh, {render=refresh,updateFields}={}){
 const dialog=repoDialog(title,body,button(label,'repo-confirm',actionClass,updateFields?'disabled':'')+button('Cancel','repo-close','',actionClass==='danger'?'autofocus':''));
 const confirm=dialog.querySelector('[data-action=repo-confirm]');
 const cancel=dialog.querySelector('[data-action=repo-close]');
 const input=dialog.querySelector('input'),choice=dialog.querySelector('select');
 let pending=false;
 const validate=()=>{
   let invalid=false;
   if(input){
     const value=input.value.trim();
     invalid=input.hasAttribute('data-delete-reason')?input.required&&!value:
       (!value&&!input.hasAttribute('data-allow-empty'))||value===input.defaultValue.trim();
   }
   confirm.disabled=pending||Boolean(choice&&!choice.value)||invalid;
 };
 const syncFields=()=>{updateFields?.(dialog,choice,input);validate();};
 choice?.addEventListener('change',syncFields);
 dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
 dialog.addEventListener('click',event=>event.stopPropagation());
 if(input){
   input.addEventListener('input',validate);
   input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();confirm.click();}});
   if(!input.disabled){input.focus();input.select();}
 }
 syncFields();
 confirm.onclick=async()=>{
   pending=true;confirm.setAttribute('aria-busy','true');confirm.disabled=true;cancel.disabled=true;
   if(input)input.readOnly=true;
   if(choice)choice.disabled=true;
   let result;
   try{
     result=await save(input?.value.trim(),choice?.value);
   }catch(error){
     dialog.querySelector('[role=alert]').textContent=error.message;
     pending=false;confirm.removeAttribute('aria-busy');cancel.disabled=false;
     if(choice)choice.disabled=false;
     if(input){input.readOnly=false;if(!input.disabled)input.focus();else choice?.focus();}
     validate();return;
   }
   dialog.close();
   try{await render();afterRefresh?.(result);}catch(error){toast(error.message,true);}
 };
 return dialog;
}
function folderContents(folderIds,folders,cases){
 const subtree=new Set(folderIds);
 for(const id of subtree){
   for(const folder of folders)if(folder.parent_id===id)subtree.add(folder.id);
 }
 return {subtree,contained:new Set(cases.filter(c=>subtree.has(c.folder_id)).map(c=>c.id))};
}
function folderRemovalChoice(count){
 return count?`<label class="field"><span>Test Cases inside selected folders (${count})</span><select><option value="">Choose an action</option><option value="keep">Move to parent folder</option><option value="delete">Delete with folders</option></select></label>`:'';
}
function removalList(label,names){
 const items=names.map(name=>'<li>'+escape(name)+'</li>').join('');
 return `<div>${label} (${names.length})${items?'<ul>'+items+'</ul>':''}</div>`;
}
function deleteSelectionDialog({title,selection,folders,cases,caseName,tasks,caseDeletionNote,save,render}){
 const {subtree,contained}=folderContents(selection.folder_ids,folders,cases);
 const direct=new Set(selection.case_ids.filter(id=>!contained.has(id)));
 const body=folderRemovalChoice(contained.size)+'<div data-removal-impact></div>'+
   '<label class="field" data-reason-field hidden><span>Reason for deleting cases<span class="required-marker"> (required)</span></span><input data-delete-reason disabled></label>';
 let previousCaseIds=new Set();
 const updateFields=(dialog,choice,reason)=>{
   const impact=dialog.querySelector('[data-removal-impact]');
   const ready=!choice||Boolean(choice.value);
   const removed=ready?cases.filter(c=>direct.has(c.id)||(choice?.value==='delete'&&contained.has(c.id))):[];
   const ids=new Set(removed.map(c=>c.id));
   if(ids.size!==previousCaseIds.size||removed.some(c=>!previousCaseIds.has(c.id)))reason.value='';
   previousCaseIds=ids;
   if(ready){
     const folderNames=folders.filter(f=>subtree.has(f.id)).map(f=>f.folder_path||f.name);
     const count=folderNames.length+removed.length;
     let summary=`<p role="status">Items to delete: ${count} (Folders: ${folderNames.length}, Test Cases: ${removed.length})</p>`;
     const groups=[];
     if(folderNames.length)groups.push(removalList('Folders to delete',folderNames));
     if(removed.length)groups.push(removalList('Test Cases to delete',removed.map(caseName)));
     summary+='<div class="removal-names" role="region" aria-label="Names of items to delete" tabindex="0">'+groups.join('')+'</div>';
     if(removed.length&&caseDeletionNote)summary+='<p>'+escape(caseDeletionNote)+'</p>';
     if(tasks&&removed.length){
       const affected=tasks.filter(t=>t.testcases.some(c=>ids.has(c.id))).length;
       const message=affected===0?'No Tasks are affected.':
         `Results and logs for these cases will be removed from ${affected} affected ${affected===1?'Task':'Tasks'}.`;
       summary+='<p data-task-impact>'+message+'</p>';
     }
     impact.innerHTML=summary;
   }else impact.replaceChildren();
   const needsReason=ids.size>0;
   reason.closest('label').hidden=reason.disabled=!needsReason;
   reason.required=needsReason;
   if(needsReason)reason.focus();
   else choice?.focus();
 };
 return planOperationDialog(title,body,'Delete','danger',save,undefined,{render,updateFields});
}
function recoverRepositoryOrders(entries,currentCases=[],currentFolders=[]){
 // An absent override used natural name order. Reconstruct it only from the
 // Case names and membership recorded by the time of this write.
 const cases=new Map(),folders=new Map(),orders=new Map(),recovered=new Map();
 function apply(id,record){
   if(id.startsWith('order:')){
     if(record)orders.set(id.slice(6),record.order);else orders.delete(id.slice(6));
   }else if(record?.folder_path)folders.set(id,record);
   else if(record?.name&&record.folder)cases.set(id,{...record,id});
   else if(!record){cases.delete(id);folders.delete(id);}
 }
 const paths=new Map(currentFolders.map(f=>[f.id,f.folder_path]));
 for(const f of currentFolders)apply(f.id,f);
 for(const c of currentCases)apply(c.id,{name:c.name,folder:paths.get(c.folder_id),version:c.modified_at});
 // Seed unchanged siblings from the current directory, then rewind recorded
 // objects to their first known state before replaying transactions in order.
 for(const entry of entries){
   for(const c of entry.changes||[])apply(c.item,c.before);
 }
 function compare(a,b){
   const left=a.name.toLowerCase().split(/(\d+)/),right=b.name.toLowerCase().split(/(\d+)/);
   for(let i=0;i<Math.min(left.length,right.length);i++){
     const x=i%2?BigInt(left[i]):left[i],y=i%2?BigInt(right[i]):right[i];
     if(x!==y)return x<y?-1:1;
   }
   if(left.length!==right.length)return left.length-right.length;
   const av=a.version||'',bv=b.version||'';
   return av<bv?-1:av>bv?1:a.id<b.id?-1:a.id>b.id?1:0;
 }
 function positions(path){
   const parent=[...folders].find(([,v])=>v.folder_path===path);
   if(!parent)return [];
   const order=orders.get(parent[0])||[],rank=new Map(order.map((id,i)=>[id,i]));
   const children=[...folders].filter(([,v])=>v.folder_path.slice(0,v.folder_path.lastIndexOf('/'))===path)
     .sort((a,b)=>a[1].position-b[1].position).map(([id])=>'folder:'+id);
   const rows=[...cases.values()].filter(c=>c.folder===path);
   if(rows.some(c=>!rank.has(c.id)&&!/^[\x20-\x7e]+$/.test(c.name)))return [];
   const byRank=(a,b)=>(rank.get(a)??rank.size)-(rank.get(b)??rank.size);
   rows.sort((a,b)=>byRank(a.id,b.id)||compare(a,b));
   const keys=children.concat(rows.map(c=>c.id));
   if(order.some(id=>id.startsWith('folder:')))keys.sort(byRank);
   return keys.map((id,position)=>[id,{path,position}]);
 }
 for(const entry of [...entries].reverse()){
   const changes=entry.changes||[],change=changes[0];
   if(entry.operation==='move'&&changes.length===1&&change.item?.startsWith('order:')&&
      change.before===null&&Array.isArray(change.after?.order)){
     const {folder,order}=change.after;
     const known=[...cases.values()].filter(c=>c.folder===folder);
     if(known.length===order.length&&new Set(order).size===order.length&&order.every(id=>cases.get(id)?.folder===folder)&&
        known.every(c=>/^[\x20-\x7e]+$/.test(c.name))){
       known.sort(compare);
       recovered.set(entry,{folder,order:known.map(c=>c.id)});
     }
   }
   const touched=new Set();
   if(!entry.changed_items&&['move','case_move'].includes(entry.operation)){
     for(const c of changes)if(c.before?.name&&c.after?.name&&c.before.folder!==c.after.folder){
       touched.add(c.before.folder);touched.add(c.after.folder);
     }
   }
   const prior=new Map([...touched].flatMap(positions));
   for(const c of changes)apply(c.item,c.after);
   if(prior.size){
     const moves=new Map();
     for(const [id,to] of [...touched].flatMap(positions)){
       const from=prior.get(id);
       if(from&&(from.path!==to.path||from.position!==to.position)){
         moves.set(id,{identity:id,item:cases.get(id)?.name||folders.get(id.slice(7))?.folder_path||id,
           kind:id.startsWith('folder:')?'Folder':'Test Case',move:{source:from,destination:to}});
       }
     }
     if(moves.size)recovered.set(entry,{moves});
   }
 }
 return recovered;
}
function historyDetails(entry,caseNames,historyDirectory,automaticOrder){
 const changes=entry.changes||[];
 const deleted=entry.operation==='folder_modify'&&changes.some(c=>c.before?.folder_path&&!c.after);
 const operations={folder_create:'Create folder',folder_modify:deleted?'Delete folder':'Update folder',
   import:'Import Test Cases', remove:'Delete Test Case',replace:'Replace Test Case',move:'Move items',
   delete:'Delete items',resort:'Sort','Sort Test Cases':'Sort',case_move:'Move Test Cases','Edit Case Note':'Edit Name Suffix'};
 const operation=operations[entry.operation]||entry.operation;
 function legacyItems(){
   const items=new Map();
   for(const c of changes){
     if(c.item?.startsWith('order:'))continue;
     const a=c.before||{},b=c.after||{};
     if(!Object.keys({...a,...b}).some(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])))continue;
     const summary=entry.action_items?.find(s=>s.identity===c.item||(s.kind===c.kind&&s.item===c.item));
     const key=summary?.identity||c.item;
     const previous=items.get(key);
     items.set(key,{...c,...(summary?.move?{move:summary.move}:{}),before:{...previous?.before,...a},after:{...previous?.after,...b}});
   }
   // Older Repository records stored sibling order as arrays of identities.
   for(const c of changes){
     const before=c.before??automaticOrder;
     if(!c.item?.startsWith('order:')||!Array.isArray(before?.order)||!Array.isArray(c.after?.order))continue;
     const prior=new Map(before.order.map((id,index)=>[id,index]));
     c.after.order.forEach((id,index)=>{
       const from=prior.get(id);
       if(from===undefined||from===index)return;
       const existing=items.get(id);
       items.set(id,{...existing,identity:id,item:existing?.after?.name||existing?.before?.name||caseNames.get(id)||id,
         kind:id.startsWith('folder:')?'Folder':'Test Case',
         move:{source:{path:before.folder,position:from},destination:{path:c.after.folder,position:index}}});
     });
   }
   for(const [id,row] of automaticOrder?.moves||[])items.set(id,{...items.get(id),...row});
   return [...items.values()];
 }
 const sortTarget=changes.find(c=>c.direct&&(c.after?.folder_path||c.after?.path));
 const subjects=operation==='Sort'?(entry.action_items??(sortTarget?[{item:sortTarget.after.folder_path||sortTarget.after.path,kind:'Folder'}]:[]))
   :(entry.changed_items??legacyItems());
 if(!subjects.length&&operation==='Sort'){
   const paths=[...new Set(changes.filter(c=>c.item?.startsWith('order:')).map(c=>c.before?.folder||c.after?.folder).filter(Boolean))];
   if(paths.length)return [{action:operation,html:escape(paths.join(', '))+' (recorded scope of changes)'}];
 }
 if(!subjects.length&&entry.operation==='move'&&changes.length===1&&changes[0].before===null&&changes[0].after?.folder){
   return [{action:operation,html:escape(changes[0].after.folder)+' · '+
     (automaticOrder?'No position change':'Manual order saved; previous positions unavailable')}];
 }
 const context=[entry.deletion_reason&&'Reason: '+entry.deletion_reason,entry.import_origin&&'Imported from '+
   (entry.import_origin.type==='plan'?'Plan · '+entry.import_origin.name:entry.import_origin.type==='repository'?'Repository':'Python source')].filter(Boolean);
 function value(key,v){
   if(v==null)return '—';
   if(['version','modified_at','created_at'].includes(key)&&/^\d{4}-\d{2}-\d{2}T/.test(v))return TaipeiTime.format(v);
   return typeof v==='string'?v:JSON.stringify(v);
 }
 return (subjects.length?subjects:[null]).map(c=>{
   if(!c)return {action:operation,html:(operation==='Sort'?'Folder not recorded':'Item changes unavailable')+context.map(v=>' · '+escape(v)).join('')};
   const a=c.before||{},b=c.after||{};
   const kind=c.kind||(a.folder_path||b.folder_path?'Folder':'Test Case');
   const movedPosition=a.position!=null&&b.position!=null&&a.position!==b.position&&
     Object.keys({...a,...b}).every(k=>['position','folder','path','folder_path'].includes(k)||JSON.stringify(a[k])===JSON.stringify(b[k]));
   const deletion=/^(Delete|Remove)\b/i.test(operation);
   const relocated=deletion&&a.folder!=null&&b.folder!=null&&a.folder!==b.folder;
   const imported=c.import_case;
   const versionChange=kind==='Test Case'&&['replace','Update Test Case'].includes(entry.operation)&&
     typeof b.version==='string'&&b.version!==''&&a.version!==b.version;
   const moving=!imported&&!versionChange&&(c.move||/^(Move|Reorder)/i.test(operation)||movedPosition||relocated);
   const noun=kind==='Folder'?'folder':'Case';
   let action=operation;
   if(imported)action=imported.action==='overwrite'?'Overwrite Case':'Add Case';
   else if(moving)action='Move '+noun;
   else if(deletion)action=(Object.keys(b).length?'Update ':'Delete ')+noun;
   const identity=c.identity||c.item;
   const name=b.name||a.name||b.path||a.path||b.folder_path||a.folder_path||
     (c.identity||c.kind?c.item:caseNames.get(identity)||c.item);
   if(moving){
     const from=c.move?.source||{path:a.folder??a.path??a.folder_path,position:a.position};
     const to=c.move?.destination||{path:b.folder??b.path??b.folder_path,position:b.position};
     const location=(title,point)=>'<dt>'+title+'</dt><dd><span data-no-translate>'+escape(point.path??'—')+
       '</span> · position '+escape(String(point.position??'—'))+'</dd>';
     const html='<span data-no-translate>'+escape(name)+'</span><dl class="history-locations">'+
       location('From',from)+location('To',to)+'</dl>'+context.map(v=>'<div>'+escape(v)+'</div>').join('');
     return {action,html};
   }
   let label=escape(name);
   if(versionChange){
     // Older Repository records identify the case in the change itself.
     const repositoryId=c.case_history?.repository_id||
       (entry.operation==='replace'&&historyDirectory?.has(identity)?identity:null);
     if(repositoryId)label='<button type="button" data-timeline="'+escape(repositoryId)+'" data-through="'+escape(b.version)+'">'+label+'</button>';
   }
   const details=[];
   for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
       if(JSON.stringify(a[k])===JSON.stringify(b[k]))continue;
       if(imported&&(k==='folder'||k==='action'))continue;
       if(['name','path','folder_path'].includes(k)&&(a[k]==null||b[k]==null))continue;
       if(k==='parameters'){
         for(const param of new Set([...Object.keys(a[k]||{}),...Object.keys(b[k]||{})])){
           const old=a[k]?.[param],next=b[k]?.[param];
           if(JSON.stringify(old)!==JSON.stringify(next))details.push(param+' · '+value(k,old)+' → '+value(k,next));
         }
       }else details.push(k+' · '+(a[k]==null?value(k,b[k]):b[k]==null?value(k,a[k]):value(k,a[k])+' → '+value(k,b[k])));
   }
   let locations='';
   if(imported){
     const origin=entry.import_origin;
     const source=origin?.type==='plan'?origin.name:'Repository';
     const location=(title,scope,path)=>'<dt>'+title+'</dt><dd data-no-translate>'+escape(scope)+' · '+escape(path)+'</dd>';
     locations='<dl class="history-locations">'+location('From',source,imported.source_path)+
       location('To',imported.destination_plan,imported.destination_path)+'</dl>';
   }else details.push(...context);
   return {action,html:'<span data-no-translate>'+label+'</span>'+locations+details.map(v=>'<div data-no-translate>'+escape(v)+'</div>').join('')};
 });
}
function historyRows(entries,caseNames,historyDirectory,recovered){
 const groups=new Map();
 for(const [index,entry] of entries.entries()){
   const time=TaipeiTime.format(entry.time),operator=entry.operator||'—';
   for(const {action,html} of historyDetails(entry,caseNames,historyDirectory,recovered.get(entry))){
     // Keep separately recorded case revisions individually accessible even within the same second.
     const perCase=entry.operation==='replace'||entry.operation==='Update Test Case';
     const key=JSON.stringify([time,entry.operator||null,action,perCase?index:null]);
     if(!groups.has(key))groups.set(key,{time,operator,action,items:[]});
     groups.get(key).items.push(html);
   }
 }
 return Array.from(groups.values(),({time,operator,action,items})=>{
   const details=items.length===1?' · '+items[0]:items.map(html=>'<div class="history-change">'+html+'</div>').join('');
   return '<tr><td class="timestamp">'+escape(time)+'</td><td>'+escape(operator)+'</td><td><strong>'+escape(action)+'</strong>'+details+'</td></tr>';
 }).join('');
}
async function showCaseHistory(plan=null){
 const dialog=repoDialog('Activity Log · '+(plan?plan.name:'Repository'),'<p role="status">Loading…</p>');
 const body=dialog.querySelector('.repo-view-content');
 try{
   const entries=await api(plan?'/api/plans/'+encodeURIComponent(plan.id)+'/history':'/api/repository/history');
   if(!entries.length){body.innerHTML='<p>No changes recorded.</p>';return;}
   const caseNames=new Map((state.repository||[]).map(c=>[c.id,c.name]));
   for(const f of state.repositoryFolders||[])caseNames.set('folder:'+f.id,f.folder_path);
   const recovered=plan?new Map():recoverRepositoryOrders(entries,state.repository,state.repositoryFolders);
   const rows=historyRows(entries,caseNames,plan?null:state.historyDirectory,recovered);
   body.innerHTML='<table><thead><tr><th>Time</th><th>Operator</th><th>Change</th></tr></thead><tbody>'+rows+'</tbody></table>';
   body.onclick=event=>{
     const link=event.target.closest('[data-timeline]');
     if(link)openCaseTimeline(link.dataset.timeline,link.dataset.through);
   };
 }catch(e){body.textContent='';dialog.querySelector('[role=alert]').textContent=e.message;}
}
function diffButton(id){
 return '<button type="button" data-toggle-diff aria-expanded="false" aria-controls="'+escape(id)+'">Show Diff</button>';
}
function toggleDiff(event){
 const button=event.target.closest('[data-toggle-diff]');
 if(!button)return;
 const detail=event.currentTarget.querySelector('#'+CSS.escape(button.getAttribute('aria-controls')));
 detail.hidden=!detail.hidden;
 button.setAttribute('aria-expanded',String(!detail.hidden));
 button.textContent=detail.hidden?'Show Diff':'Hide Diff';
}
function renderCaseTimeline(body,identity,entries,plan=null,all=false){
 const latest=entries.at(-1);
 const adopted=plan?.adopted;
 const visible=plan&&!all?entries.filter(entry=>adopted&&entry.modified_at>adopted):entries;
 const rows=[...visible].reverse().map((entry,index)=>{
   const version=escape(TaipeiTime.format(entry.modified_at));
   const notes=[...entry.summary];
   if(entry.kind==='import')notes.unshift('Initial import.');
   if(entry.kind==='baseline')notes.unshift('Tracking baseline. Earlier changes were not recorded.');
   const summary='<ul>'+notes.map(note=>'<li>'+escape(note)+'</li>').join('')+'</ul>';
   const hasDiff=entry.diff!==null;
   const diffId='case-history-diff-'+identity+'-'+index;
   const control=hasDiff?diffButton(diffId):'—';
   const detail=hasDiff?'<tr id="'+escape(diffId)+'" hidden><td colspan="3"><p>'+escape(entry.modify_from?TaipeiTime.format(entry.modify_from):'Unknown base')+' → '+version+'</p><pre class="case-source-code" data-no-translate>'+escape(entry.diff||'No textual differences.')+'</pre></td></tr>':'';
   return '<tr><td class="timestamp">'+version+(adopted&&entry.modified_at===adopted?'<br><small>Adopted by Plan</small>':'')+'</td><td>'+summary+'</td><td>'+control+'</td></tr>'+detail;
 }).join('');
 body.innerHTML=(plan?'':'<p class="case-history-identity"><strong>'+escape(latest.name)+'</strong><span>Repository ID</span><span>'+escape(identity)+'</span></p>')+
   (latest.deleted_at?'<p>Source deleted · '+escape(TaipeiTime.format(latest.deleted_at))+' · '+escape(latest.deletion_reason)+'</p>':'')+
   (plan&&!entries.some(r=>r.modified_at===adopted)?'<p>Earlier changes are not fully recorded.</p>':'')+
   '<table class="case-history-table"><thead><tr><th>Version</th><th>Change Summary</th><th>Diff</th></tr></thead><tbody>' +(rows||'<tr><td colspan="3">'+(adopted?'No later recorded changes.':'No confirmed pending changes.')+'</td></tr>')+'</tbody></table>'+
   (plan?'<label><input type="checkbox" data-all-history '+(all?'checked':'')+'> Show full history</label>':'');
 const checkbox=body.querySelector('[data-all-history]');
 if(checkbox)checkbox.onchange=()=>{
   renderCaseTimeline(body,identity,entries,plan,checkbox.checked);
   body.querySelector('[data-all-history]').focus();
 };
 body.onclick=toggleDiff;
}

async function openCaseTimeline(identity,through){
 const dialog=repoDialog('Case History','<p role="status">Loading…</p>');
 const body=dialog.querySelector('.repo-view-content');
 try{
   const query=through===undefined?'':'?'+new URLSearchParams({through});
   const entries=await api('/api/repository/testcases/'+encodeURIComponent(identity)+'/history'+query);
   if(entries.length)renderCaseTimeline(body,identity,entries);
   else body.textContent='No recorded history through this version.';
 }catch(error){body.textContent=error.message;}
}
function replacementPreviewItem(item,index){
 const meta=item.metadata;
 const target=state.repository.find(c=>c.id===item.repository_id);
 const folder=target&&state.repositoryFolders.find(f=>f.id===target.folder_id);
 const diffId='replacement-diff-'+index;
 function version(label,value){
   const display=value?TaipeiTime.format(value):'—';
   return '<div><dt>'+label+'</dt><dd class="timestamp" title="'+escape(value)+'">'+escape(display)+'</dd></div>';
 }
 const name=item.current_name;
 return '<section class="replacement-item"><h3 data-no-translate>'+escape(item.filename)+'</h3>'+
   (name?'<p>Repository Case · <strong data-no-translate>'+escape(name)+'</strong>'+
     (folder?' <span class="help" data-no-translate>'+escape(folder.folder_path)+'</span>':'')+'</p>':'')+
   (meta?.name&&meta.name!==name?'<p>Replacement Case · <strong data-no-translate>'+escape(meta.name)+'</strong></p>':'')+
   (name||meta?'<dl class="replacement-versions">'+version('Current version',item.previous_modified_at)+
     version('Base version',meta?.modify_from)+version('New version',meta?.modified_at)+'</dl>':'')+
   (meta?.change_summary?.length?'<ul>'+meta.change_summary.map(text=>'<li>'+escape(text)+'</li>').join('')+'</ul>':'')+
   (typeof item.diff==='string'?diffButton(diffId)+'<pre class="case-source-code" id="'+diffId+'" data-no-translate hidden>'+escape(item.diff||'No textual differences.')+'</pre>':'')+
   (item.error?'<p class="plan-create-error">'+escape(item.error)+'</p>':'')+'</section>';
}
function openRepositoryReplacement(){
 const selected=state.repositorySelection||new Set();
 const included=folderSelectionContents(selected,state.repositoryFolders,state.repository);
 const caseIds=[...new Set([...selected,...included].filter(key=>key.startsWith('case:')).map(key=>key.slice(5)))];
 if(selected.size&&!caseIds.length)return;
 const singleCase=selected.size===1&&selected.has('case:'+caseIds[0]);
 const dialog=repoDialog('Replace Test Cases',
   '<label class="field"><span>Python files</span><input type="file" accept=".py" multiple></label>'+
   '<p data-match-scope></p><p role="status"></p><div data-candidate></div>',
   button('Replace','repo-confirm','danger','disabled')+button('Cancel','repo-close'));
 const input=dialog.querySelector('input'),preview=dialog.querySelector('[data-candidate]');
 const confirm=dialog.querySelector('[data-action=repo-confirm]'),cancel=dialog.querySelector('[data-action=repo-close]');
 const error=dialog.querySelector('[role=alert]'),status=dialog.querySelector('[role=status]'),scope=dialog.querySelector('[data-match-scope]');
 let revision=0,pending=false,payload=null;
 function matchScope(fileCount){
   if(singleCase&&fileCount<=1){
     const target=state.repository.find(c=>c.id===caseIds[0]);
     scope.textContent='Selected Case · '+target.name+'. Multiple files match by Case name across the Repository.';
     return {case_ids:caseIds};
   }
   if(!singleCase&&selected.size){
     scope.textContent='Match by Case name within the selection ('+caseIds.length+' Cases).';
     return {case_ids:caseIds};
   }
   scope.textContent='Match by Case name across the Repository.';
   return {};
 }
 matchScope(0);
 preview.onclick=toggleDiff;
 dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault();});
 async function loadPreview(){
   if(pending)return;
   const request=++revision,chosen=Array.from(input.files),scopeData=matchScope(chosen.length);
   payload=null;confirm.disabled=true;confirm.textContent='Replace';
   preview.replaceChildren();error.textContent='';status.textContent='';
   if(!chosen.length)return;
   status.textContent='Previewing files…';
   try{
     const files=await Promise.all(chosen.map(async file=>({filename:file.name,source:await file.text()})));
     if(request!==revision||!dialog.open)return;
     if(singleCase&&files.length===1)files[0].repository_id=caseIds[0];
     const result=await api('/api/repository/replacements/preview','POST',{...scopeData,files});
     if(request!==revision||!dialog.open)return;
     preview.innerHTML=result.items.map(replacementPreviewItem).join('');
     const count=files.length,issues=result.items.filter(item=>item.error).length;
     if(!result.valid){
       status.textContent=issues+' of '+count+' files need attention. Choose corrected files to continue.';
       return;
     }
     payload={...scopeData,files:files.map((file,index)=>({...file,repository_id:result.items[index].repository_id,
       previous_modified_at:result.items[index].previous_modified_at}))};
     const label=count===1?'1 Case':count+' Cases';
     status.textContent=label+' ready for replacement.';
     confirm.textContent='Replace '+label;confirm.disabled=false;
   }catch(e){
     if(request===revision&&dialog.open){status.textContent='';error.textContent=e.message;}
   }
 }
 input.onchange=loadPreview;
 confirm.onclick=async()=>{
   if(pending||!payload)return;
   pending=true;confirm.setAttribute('aria-busy','true');input.disabled=confirm.disabled=cancel.disabled=true;error.textContent='';
   try{
     const result=await api('/api/repository/replacements/confirm','POST',payload);
     dialog.close();toast(result.count===1?'1 Test Case replaced.':result.count+' Test Cases replaced.');
   }catch(e){
     pending=false;confirm.removeAttribute('aria-busy');input.disabled=cancel.disabled=false;
     await loadPreview();
     if(dialog.open)error.textContent=e.message;
     return;
   }
   try{await draw();}catch(e){toast(e.message,true);}
 };
}
async function repositoryOperation(action,element){
 if(action==='repo-show-preview'){
  state.repositoryCodeView=element.dataset.previewMode==='code';
  refreshRepoSelection();
  return;
 }
 const selection=repositorySelectionData(),folder=selection.folder_ids[0],current=state.repository.find(c=>c.id===selection.case_ids[0]);
 const root=state.repositoryFolders.find(f=>f.is_root).id,parent=folder||current?.folder_id||root;
 const existing={'repo-folder':'new-repository-folder','repo-import':'new-repository-case','repo-sort':'resort-repository-folder'};
 if(existing[action]){const control=document.querySelector(`[data-action="${action}"]`);control.dataset.id=parent;return doAction(existing[action],control);}
 if(action==='repo-rename'){
  const target=state.repositoryFolders.find(f=>f.id===folder);
  if(!target||target.is_root)return;
  return planOperationDialog('Rename folder',`<label class="field"><span>Folder name</span><input required maxlength="100" value="${escape(target.name)}"></label>`,
   'Rename','plan-edit',name=>api('/api/repository/folders/'+encodeURIComponent(target.id),'PATCH',{name}));
 }
 if(action==='repo-history')return showCaseHistory();
 if(action==='repo-delete'){
  if(!canDeleteRepoSelection())return;
  return deleteSelectionDialog({title:'Delete selected items from Repository?',selection,
    folders:state.repositoryFolders,cases:state.repository,caseName:c=>c.name,render:draw,
    caseDeletionNote:'Existing copies in Plans will be kept.',
    save:async(reason,choice)=>{
      await api('/api/repository/batch','POST',{...selection,action:'delete',confirm:true,reason,keep_cases:choice!=='delete'});
      state.repositorySelection.clear();state.repositoryDefinition=null;
    }});
 }
 if(action==='repo-replace')openRepositoryReplacement();
}
for(const type of ['click','keydown']){
 document.addEventListener(type,event=>{
  if(!document.body.classList.contains('repository-page'))return;
  const row=event.target.closest('#repository-table tr');
  if(!row||event.target.closest('input,select')||(type==='keydown'&&!['Enter',' '].includes(event.key)))return;
  if(!row.matches('[data-folder-node],[data-repository-id]'))return;
  event.preventDefault();event.stopImmediatePropagation();
  state.repositoryPreviewId=row.dataset.repositoryId||null;
  selectRepoRow(row,event);
  row.focus({preventScroll:true});
  const toggle=row.querySelector('.folder-collapse');
  if(!folderDisclosureHit(row,event,toggle))return;
  const id=row.dataset.folderNode;
  const collapsed=state.repoSearch?.trim()?state.repoSearchCollapse.ids:state.repositoryCollapsed;
  if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
  if(!state.repoSearch?.trim())saveFolderExpansions();
  redrawFolderList(row.closest('.repository-list'),repositoryTable());
  repoRows().find(r=>r.dataset.folderNode===id)?.querySelector('.folder-collapse')?.focus({preventScroll:true});
 },true);
}

function repositoryMainTable(){
 const query=(state.repoSearch||'').trim().toLowerCase();
 if(state.repoSearchCollapse?.query!==query)state.repoSearchCollapse={query,ids:new Set()};
 const collapsed=query?state.repoSearchCollapse.ids:state.repositoryCollapsed;
 function folderRow(folder,depth){
  const contents=treeChildren(
   state.repositoryFolders.filter(f=>f.parent_id===folder.id).sort((a,b)=>a.position-b.position),
   state.repository.filter(c=>c.folder_id===folder.id&&KeywordSearch.matches(repositorySearchText(c,state.historyDirectory?.get(c.id)?.names),query)),
   folder.child_order,f=>folderRow(f,depth+1),c=>`<tr tabindex="0" data-repository-id="${escape(c.id)}" draggable="true" style="--depth:${depth+1}"><td><div class="case-selection-label"><strong>${automation(c.metadata.automation)}${caseListCaption(c.name)}</strong></div></td></tr>`);
  if(query&&!contents)return '';
  const showEmptyRow=folder.is_root&&!contents;
  const open=!collapsed.has(folder.id);
  const toggle=contents?button(caseFolderTriangle,'toggle-repository-folder','folder-collapse',`data-id="${escape(folder.id)}" aria-label="Toggle folder" aria-expanded="${open}"`):'<span class="folder-collapse-spacer" aria-hidden="true"></span>';
  const rename=state.repositoryRename===folder.id?`<input class="repository-rename" data-id="${escape(folder.id)}" aria-label="Folder name" value="${escape(folder.name)}" maxlength="100">`:'';
  return `<tr tabindex="0" class="repository-folder-row" data-folder-node="${escape(folder.id)}" draggable="${!folder.is_root}" style="--depth:${depth}"><td><div class="repository-folder-line">${toggle}<button class="repository-folder-name" aria-pressed="false" title="${escape(folder.folder_path)}">${planFolderLabel(folder.name,folder.is_root?state.repository.length:undefined)}</button>${rename}</div></td></tr>${showEmptyRow?'<tr><td>No Test Cases</td></tr>':open?contents:''}`;
 }
 const rows=state.repositoryFolders.filter(f=>!f.parent_id).map(f=>folderRow(f,0)).join('');
 return `<div class="table-wrap repository-scroll"><table id="repository-table" class="case-list-tree repository-hierarchy case-list-columns" aria-label="Repository folders and Test Cases"><tbody>${query&&!rows?noCaseSearchResults:rows}</tbody></table></div>`;
}

function repositoryAddRows(plan,query){
 const selected=selectedRepositoryFolder();
 const collapsed=query?state.repositoryAddSearchCollapse:state.repositoryCollapsed;
 const caseRow=(c,depth)=>{
  const exists=plan.testcases.some(t=>t.tc_name.toLowerCase()===c.name.toLowerCase());
  return `<tr tabindex="0" data-repository-id="${escape(c.id)}" style="--depth:${depth}"><td><div class="case-selection-label">${repositoryCheck('case',c.id)}<strong>${automation(c.metadata.automation)}${escape(c.name)}</strong></div><p class="help">${sourceDateLabel(c)}</p></td><td>${button(exists?'Already in Plan':'Add to Plan','add-case',exists?'':'primary',`data-id="${escape(c.id)}" ${exists||plan.locked?'disabled':''}`)}</td></tr>`;
 };
 function folderRow(f,depth){
  const folders=state.repositoryFolders.filter(child=>child.parent_id===f.id).sort((a,b)=>a.position-b.position);
  const cases=state.repository.filter(c=>c.folder_id===f.id);
  const children=folders.map(child=>folderRow(child,depth+1));
  const count=cases.length+children.reduce((sum,child)=>sum+child.count,0);
  const contents=children.map(child=>child.html).join('')+cases.filter(c=>KeywordSearch.matches(sourceSearchText(c),query)).map(c=>caseRow(c,depth+1)).join('');
  if(query&&!contents)return {count,html:''};
  const open=!collapsed?.has(f.id);
  const check=f.is_root?'<input type="checkbox" disabled data-selection-root="repository" aria-label="BMC">':repositoryCheck('folder',f.id);
  const toggle=button('<svg class="disclosure-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/action-icons.svg#chevron"/></svg>','toggle-repository-folder','folder-collapse',`data-id="${escape(f.id)}" aria-label="Toggle folder" aria-expanded="${open}"`);
  const html=`<tr tabindex="0" class="repository-folder-row" data-folder-node="${escape(f.id)}" data-action="select-repository-folder" data-id="${escape(f.id)}" style="--depth:${depth}"><td><div class="repository-folder-line">${check}${toggle}<button type="button" class="repository-folder-name" data-action="select-repository-folder" data-id="${escape(f.id)}" aria-pressed="${selected?.id===f.id}" title="${escape(f.folder_path)}">${icon('planFolder')}<strong>${escape(f.name)}</strong><span class="repository-folder-count">(${count})</span></button></div></td><td><div class="actions">${button('Add folder to Plan','add-repository-folder','small-button',`data-id="${escape(f.id)}" ${plan.locked?'disabled':''}`)}</div></td></tr>`;
  return {count,html:html+(open?contents:'')};
 }
 const rows=state.repositoryFolders.filter(f=>!f.parent_id).map(f=>folderRow(f,0).html).join('');
 return query&&!rows?noCaseSearchResults:rows;
}
function repositoryTable(add=false,plan=null){
 state.repositoryCollapsed=savedFolderCollapse('repository',state.repositoryFolders);
 if(!add)return repositoryMainTable();
 const query=state.repositoryAddSearch||'';
 return `<div class="toolbar"><label><span class="sr-only">Find Test Case</span><input id="repository-search" type="search" placeholder="Find Test Case" value="${escape(query)}"></label></div><div class="table-wrap repository-scroll"><table id="repository-table" class="repository-hierarchy"><thead><tr><th>${listSelectAll('repository')}Directory / Test Case</th><th>Plan action</th></tr></thead><tbody>${repositoryAddRows(plan,query.trim())}</tbody></table></div>`;
}
function repositoryWorkspace(add=false,plan=null){
 const selected=selectedRepositoryFolder();state.repositoryFolder=selected.id;
 if(add)return `<div class="repository-layout"><div class="repository-list">${repositoryTable(true,plan)}</div></div>`;
 const left=`${repositoryTools()}<div class="repository-list">${repositoryTable()}</div>`;
 return casePreviewLayout('has-preview','repository-preview',left,repositoryPreviewContent());
}
async function refreshRepositoryPreview(pane,id,awaitingSelection){
 const code=Boolean(state.repositoryCodeView);
 const mode=code?'code':'step';
 const bar=$('#repository-command-bar');
 const record=state.repository.find(c=>c.id===id);
 syncPreviewCommands(bar,mode,Boolean(record)&&!awaitingSelection);
 const history=$('[data-action="view-standard-history"]',bar);
 history.disabled=!record;
 history.dataset.id=id||'';
 history.dataset.through=record?.metadata?.modified_at??record?.source_modified_at??'';
 if(pane.dataset.caseId===(id||'')&&pane.dataset.mode===mode)return;
 pane.dataset.caseId=id||'';
 pane.dataset.mode=mode;
 pane.innerHTML=repositoryPreviewContent(id,code);
 if(!id||!code)return;
 const body=pane.querySelector('.plan-step-scroll');
 try{
  const definition=await api('/api/repository/testcases/'+encodeURIComponent(id));
  if(!body.isConnected)return;
  const pre=document.createElement('pre');
  pre.setAttribute('data-no-translate','');
  pre.textContent=definition.source;
  body.replaceChildren(pre);
 }catch(error){
  if(body.isConnected)body.textContent=error.message;
 }
}
function repositoryPreviewContent(id,code=false){
 const record=state.repository.find(c=>c.id===id);
 if(!record)return `<div class="plan-step-heading empty-case-preview">
  <div class="plan-preview-topline"><small class="plan-case-code"></small></div>
  <h2>${emptyCasePreviewTitle}</h2>
 </div><div class="plan-step-scroll"></div>`;
 const time=record.source_modified_at||record.modified_at;
 const parts=/^([A-Za-z]+(?:-\d+)+)\s+(.+)$/.exec(record.name);
 const info=record.metadata;
 const feature=escape(String(info?.feature_id??info?.Feature_ID??record.feature_id??'').trim()||'—');
 const parameters=Object.keys(info?.parameters||{}).length?parameterButton('view-parameters',id):'';
 return `<header class="plan-step-heading"><div class="plan-preview-topline"><small class="plan-case-code">${escape(parts?.[1]||'')}</small><div class="plan-case-info"><time data-no-translate>${time?escape(TaipeiTime.format(time)):''}</time><span data-feature-id data-no-translate title="${feature}">${feature}</span></div></div>
   <div class="case-preview-title"><h2>${escape(parts?.[2]||record.name)}</h2>${parameters}</div>
   <div class="plan-case-note" aria-hidden="true"></div></header><div class="plan-step-scroll">${code?'Loading code…':caseStepsMarkup(info.test_method)}</div>`;
}
async function loadRepositoryHistoryDirectory(){
 const directory=await api('/api/repository/case-histories');
 return new Map(directory.map(row=>[row.id,row]));
}
async function repositoryPage() {
 state.historyDirectory=await loadRepositoryHistoryDirectory();
 state.repository=await api('/api/repository/testcases');state.repositoryFolders=await api('/api/repository/folders');
 if(state.repositorySelection)state.repositorySelection=new Set([...state.repositorySelection].filter(key=>key.startsWith('case:')?state.repository.some(c=>c.id===key.slice(5)):state.repositoryFolders.some(f=>f.id===key.slice(7))));
 const selected=selectedRepositoryFolder(),editing=state.panel==='edit-repository-folder';
 const folderForm=['new-repository-folder','edit-repository-folder'].includes(state.panel)?`<form id="repository-folder-form" class="inline-form" data-id="${editing?escape(selected.id):''}"><h2>${editing?'Edit folder':'New folder'}</h2><p class="help">${escape(editing?selected.folder_path:selected.folder_path+'/')}</p><label class="field"><span>Name</span><input name="name" value="${editing?escape(selected.name):''}" required maxlength="100"></label><div class="form-actions"><button class="primary">${editing?'Save':'Create folder'}</button>${button('Cancel','close-panel')}</div></form>`:'';
 const header=`<div class="plan-controls"><div class="plan-current"><span id="repository-label" data-no-translate>REPOSITORY</span></div></div>`;
 return header+`<div id="repository-panel" role="region" aria-labelledby="repository-label">`+folderForm+(state.panel==='import-python'?`<form id="repository-form" class="inline-form"><h2>Add Test Case</h2><label class="field"><span>Python file</span><input type="file" name="file" accept=".py" required></label><label class="field"><span>Folder</span><select name="folder_id">${repositoryFolderOptions(selected.id)}</select></label><div class="form-actions"><button class="primary">Add to Repository</button>${button('Cancel','close-panel')}</div></form>`:'')+repositoryWorkspace()+'</div>';
}
const settingsGroups=[['BMC connection',[['host','BMC URL'],['username','Username'],['password','Password','password']]],['Console server (optional)',[['cs_host','Host'],['cs_port','Port','number'],['cs_protocol','Protocol'],['cs_username','Username'],['cs_password','Password','password']]],['DUT console commands (optional)',[['dut_connect_cmd','Connect command'],['dut_exit_cmd','Exit command'],['dut_force_connect_cmd','Force connect command']]],['DUT operating system (optional)',[['dut_os_type','OS type'],['dut_os_host_ip','Host IP'],['dut_os_username','Username'],['dut_os_password','Password','password'],['dut_os_prompt_regex','Prompt expression']]]];
async function settingsPage(task, readOnly=false) {
  let config={},missing=false; try {config=await api(`/api/tasks/${task.id}/settings`);}catch(e){if(e.status!==404)throw e;missing=true;}
  return '<h2>Connection settings</h2><p>Independent BMC and DUT connection environment for this Task. Other Tasks keep their own settings.</p>'+ (task.execution_active?'<div class="notice">This Task is executing. Connection settings are locked.</div>':'')+(missing?'<div class="notice info">Configure the BMC connection for this Task before execution.</div>':'')+`<form id="settings-form" class="settings-form"><fieldset class="connection-fields" ${task.execution_active||readOnly?'disabled':''}>${settingsGroups.map(([name,fields],i)=>`<section class="section"><h2>${name}</h2><div class="fields">${fields.map(([key,label,type='text'])=>`<label class="field"><span>${label}</span><input name="${key}" type="${type}" value="${escape(config[key]??'')}" ${key==='host'?'placeholder="https://bmc-host" required':''} autocomplete="${type==='password'?'new-password':'off'}"></label>`).join('')}${i===0?`<label class="checkbox-field"><input type="checkbox" name="verify_ssl" ${config.verify_ssl?'checked':''}>Verify TLS certificate</label>`:''}</div></section>`).join('')}${readOnly?'':`<div class="form-actions"><button class="primary">Save connection settings</button></div>`}</fieldset></form>`;
}

const executionStorageKey='bmc-execution-tabs-v1';
function executionView(){
 state.executionViews??={};
 if(!state.executionViews.global){
   let saved={};
   try{saved=JSON.parse(localStorage.getItem(executionStorageKey)||'{}')||{};}catch{}
   const pins=new Set(Array.isArray(saved.pins)?saved.pins.filter(id=>typeof id==='string'):[]);
   state.executionViews.global={active:saved.active||null,cases:{},filters:{},pins,peers:new Map(),pending:new Map()};
 }
 return state.executionViews.global;
}
function saveExecutionView(){
 const view=executionView();
 try{localStorage.setItem(executionStorageKey,JSON.stringify({active:view.active,pins:[...view.pins]}));}
 catch{toast('Unable to save the selected Task and pins. Check browser storage settings.',true);}
}
async function executionPage(project){
 const generation=state.generation,view=executionView();
 const result=await api('/api/tasks');
 if(generation!==state.generation)return '';
 const available=result.tasks.filter(t=>t.task_type==='Test');
 if(!available.some(t=>t.id===view.active))view.active=available[0]?.id||null;
 for(const id of view.pins)if(!available.some(t=>t.id===id))view.pins.delete(id);
 let task=null,plan=null;
 if(view.active){
   const selected=view.active;
   task=await api('/api/tasks/'+encodeURIComponent(selected)+'/summary');
   if(generation!==state.generation||view.active!==selected)return '';
   if(task.id!==selected)throw Error('Task response does not match the selected Task.');
   project=state.projects.find(p=>p.plans.some(plan=>plan.id===task.plan_id));
   plan=project?.plans.find(p=>p.id===task.plan_id);
   if(!plan)throw Error("This Task’s Project or Plan is unavailable. Refresh the workspace.");
   view.task=task;
 }else view.task=null;
 view.available=available;
 view.pending.clear();
 saveExecutionView();
 const groups=new Map();
 for(const item of available){
   if(!groups.has(item.project_id))groups.set(item.project_id,[]);
   groups.get(item.project_id).push(item);
 }
 const options=[...groups.values()].map(items=>{
   const choices=items.map(t=>'<option data-no-translate value="'+escape(t.id)+'" '+(t.id===view.active?'selected':'')+'>'+escape(t.name)+'</option>').join('');
   return '<optgroup label="'+escape(items[0].project_name)+'">'+choices+'</optgroup>';
 }).join('');
 const pin=task?button(icon('pin'),'execution-pin','','aria-label="Add to List" aria-pressed="'+view.pins.has(task.id)+'"'):'';
 const picker='<div class="execution-task-header"><div class="plan-current"><span data-no-translate>Execution</span>'+
   '<div class="execution-identity"><div class="execution-task-picker"><select aria-label="Task" id="execution-task-select" '+(available.length?'':'disabled')+'>'+
   '<button type="button"><selectedcontent data-no-translate></selectedcontent></button>'+
   (options||'<option>No Test Tasks</option>')+'</select>'+pin+'</div>'+
   '<div class="execution-task-details"></div></div></div>'+(task?executionSettings(plan):'')+'</div>';
 return '<h1 class="sr-only">Execution</h1>'+picker+'<section id="execution-panel" aria-label="Execution" '+(task?'data-execution-task-id="'+escape(task.id)+'"':'')+'>'+(task?executionControlsContent(project,plan,task,true):empty('No Test Tasks','Create a Test Task to view its cases.'))+'</section>';
}
function executionElementMatches(element){
 const pane=element.closest('[data-execution-task-id]');
 return !pane||pane.dataset.executionTaskId===context().task?.id;
}

async function taskManagementPage() {
  const result=await api('/api/tasks'); const project=context().project; state.managedTasks=project?result.tasks.filter(t=>t.project_id===project.id&&t.task_type==='Plan'):result.tasks;
  const plans=project?project.plans:state.projects.flatMap(p=>p.plans);
  const editing=state.managedTasks.find(t=>t.id===state.managerTaskId);
  if(['manager-new','manager-edit'].includes(state.panel)){const options=await api('/api/tasks/options');state.taskOptions=options.projects;state.taskOwners=options.owners||['TBD'];}
  const form=state.panel==='manager-new'?TaskManagement.form(state.taskOptions,null,state.taskOwners):state.panel==='manager-edit'&&editing?TaskManagement.form(state.taskOptions,editing,state.taskOwners):'';
  const selected=project?'my-task':state.managerTab||'schedule';
  const search=['schedule','my-schedule'].includes(selected)?'':state.managerSearch||'';
  if(['schedule','my-schedule'].includes(selected)){
    const range=TaskManagement.calendarRange(state.managedTasks),first=Date.parse(range.start+'T00:00:00Z')/86400000,last=Date.parse(range.end+'T00:00:00Z')/86400000;
    const requests=[];
    for(let value=first;value<=last;value+=366){const segment={start:new Date(value*86400000).toISOString().slice(0,10),end:new Date(Math.min(value+365,last)*86400000).toISOString().slice(0,10)};requests.push(api('/api/schedule/calendar?'+new URLSearchParams(segment)));}
    const calendars=await Promise.all(requests);
    TaskManagement.setCalendar({...calendars[0],...range,days:calendars.flatMap(item=>item.days)});
  }
  if(selected==='info'){
    const identity=state.route[0]==='tasks'&&state.route[1]==='info'?state.route[2]:null;
    const current=state.managedTasks.find(item=>item.id===identity);
    if(current)state.taskInfoPath=TaskManagement.infoLink(current);
    const info=current?await taskInfoPage(current,form):empty(identity?'Task not found.':'Select a Task',identity?'This Task may have been deleted.':'Choose a Task from Task List or My Task to configure its connection settings, scope and information.');
    return taskWorkspaceTabs(selected)+'<div id="task-manager-content" role="tabpanel" aria-labelledby="manager-tab-info">'+info+'</div>';
  }

  return (project?heading('Plan',project.name):taskWorkspaceTabs(selected))+
    (!state.projects.length?'<div class="notice info">Create a Project before adding Tasks. <a href="#/dashboard">Open Projects</a></div>':'')+form+
    `<div class="toolbar"><div class="actions">${['schedule','my-schedule'].includes(selected)?'':`<label><span class="sr-only">Find Task</span><input id="manager-search" type="search" placeholder="Find Task, Project or Plan" value="${escape(search)}"></label>`}${['schedule','my-schedule'].includes(selected)?'<button type="button" data-schedule-action="today">Today</button>':''}${['list','my-task'].includes(selected)?'<span id="manager-task-count" class="help" aria-live="polite"></span>':''}</div>${button('New Task','manager-new','primary',!state.projects.length?'disabled':'')}</div><div id="task-manager-content" ${project?'role="region" aria-label="Project Tasks"':`role="tabpanel" aria-labelledby="manager-tab-${selected}"`}>${TaskManagement.content(state.managedTasks,search,selected)}</div>`;
}
async function taskInfoPage(task,form){
  if(state.taskInfoId!==task.id){state.taskInfoId=task.id;state.taskInfoTab='content';state.taskInfoEditor=null;}
  const isTest=task.task_type==='Test';
  const items=[['content','Content'],...(isTest?[['scope','Scope'],['connection','Connection'],['dut','DUT Config']]:[]),['notes','Note & History']];
  if(!items.some(([key])=>key===state.taskInfoTab))state.taskInfoTab='content';
  const selected=state.taskInfoTab,metadataEdit=Boolean(form),editing=metadataEdit||Boolean(state.taskInfoEditor);
  const disabled=selected==='connection'?task.execution_active:task.locked;
  const controls=editing?(metadataEdit?'':button('Cancel','task-info-cancel')):selected==='dut'?'':button('Edit',['content','notes'].includes(selected)?'manager-edit':'task-info-edit','', 'data-id="'+escape(task.id)+'" '+(disabled?'disabled':''));
  const nav='<div class="tabs task-info-tabs" role="tablist" aria-label="Task information sections">'+items.map(([id,label])=>button(label,'task-info-tab','', 'id="task-info-tab-'+id+'" data-task-info-tab="'+id+'" role="tab" aria-selected="'+(selected===id)+'" tabindex="'+(selected===id?'0':'-1')+'" aria-controls="task-info-panel-'+id+'" data-no-translate')).join('')+'</div>';
  let body;
  if(['content','notes'].includes(selected)){
    const history=selected==='notes'||metadataEdit?await api('/api/tasks/'+encodeURIComponent(task.id)+'/history'):{history:[]};
    const notes='<h2>Notes</h2><p class="task-info-notes" data-no-translate>'+escape(task.setup.notes||'—')+'</p>'+TaskManagement.historyList(history.history);
    body=metadataEdit?form+'<div id="task-info-edit-history">'+TaskManagement.historyList(history.history)+'</div>':selected==='content'?TaskManagement.taskInfo(task,{heading:false,notes:false}):notes;
  }else if(selected==='dut')body='<h2 data-no-translate>DUT Configuration</h2>';
  else{
    const summary=await api('/api/tasks/'+encodeURIComponent(task.id)+'/summary');
    if(selected==='connection')body=await settingsPage(summary,state.taskInfoEditor!=='connection');
    else{
      const {project,plan}=taskFormContext();
      body=project&&plan?taskInfoScope(project,plan,summary,state.taskInfoEditor==='scope'):empty('Plan not found.','Reload the Task to view its scope.');
    }
  }
  return '<section class="task-info-workspace"><div class="page-heading"><h1 data-no-translate>'+escape(task.name)+'</h1><div class="actions">'+controls+'</div></div>'+nav+(metadataEdit?body:'<section id="task-info-panel-'+selected+'" role="tabpanel" aria-labelledby="task-info-tab-'+selected+'">'+body+'</section>')+'</section>';
}
function taskInfoScope(project,plan,task,editing){
  const rows=editing?plan.testcases:task.testcases;
  return (editing?'<p>Choose the Plan Test Cases included in this Task.</p><div class="toolbar"><div class="actions">'+repoIcon('Select all','scope-all','checkAll',plan.locked?'disabled':'')+repoIcon('Clear selection','scope-none','clearSelection',plan.locked?'disabled':'')+'</div><span class="help" id="scope-count">'+state.scope.size+' selected</span></div><form id="scope-form">':'')+
    '<div class="table-wrap"><table class="test-case-scope-list"><thead><tr>'+(editing?'<th>Include</th>':'')+'<th>Test Case</th><th>Folder</th><th>Latest source date</th>'+(editing?'':'<th>Status</th>')+'</tr></thead><tbody>'+rows.map(c=>'<tr>'+(editing?'<td class="check"><input type="checkbox" data-scope="'+escape(c.id)+'" aria-label="Include '+escape(c.tc_name)+'" '+(state.scope.has(c.id)?'checked':'')+' '+(plan.locked||c.script_kind!=='single'?'disabled':'')+'></td>':'')+'<td>'+automation(c.automation)+escape(c.tc_name)+'</td><td>'+escape(c.folder_path||'Unfiled')+'</td><td data-no-translate>'+sourceDateLabel(c)+'</td>'+(editing?'':'<td>'+status(c.status)+'</td>')+'</tr>').join('')+(rows.length?'':'<tr><td colspan="4">No Test Cases</td></tr>')+'</tbody></table></div>'+(editing?'<div class="form-actions"><button class="primary" '+(plan.locked?'disabled':'')+'>Save Task scope</button></div></form>':'');
}
function applyTaskInfoTab(){
  const selected=state.taskInfoTab;
  for(const tab of $$('[data-task-info-tab]')){tab.setAttribute('aria-selected',String(tab.dataset.taskInfoTab===selected));tab.tabIndex=tab.dataset.taskInfoTab===selected?0:-1;}
  for(const panel of $$('.task-info-workspace [data-info-form-panel]'))panel.hidden=panel.dataset.infoFormPanel!==selected;
}
function bindTaskInfoForm(){
  if(!$('.task-info-workspace'))return;
  const form=$('#task-manager-form');if(!form)return;
  const content=form.querySelector('.fields'),notes=document.createElement('div');
  content.dataset.infoFormPanel='content';content.id='task-info-panel-content';content.setAttribute('role','tabpanel');content.setAttribute('aria-labelledby','task-info-tab-content');
  notes.dataset.infoFormPanel='notes';notes.id='task-info-panel-notes';notes.setAttribute('role','tabpanel');notes.setAttribute('aria-labelledby','task-info-tab-notes');
  notes.append(form.elements.notes.closest('label'),form.querySelector('#manager-history-field'));
  const history=$('#task-info-edit-history');if(history){notes.append(...history.childNodes);history.remove();}
  content.after(notes);applyTaskInfoTab();
  form.addEventListener('invalid',event=>{state.taskInfoTab=event.target.closest('[data-info-form-panel]')?.dataset.infoFormPanel||'content';applyTaskInfoTab();},true);
}
function taskWorkspaceTabs(selected) {
  const tabs=['schedule','my-schedule'].includes(selected)?[['schedule','Schedule'],['my-schedule','My Schedule']]:[['list','Task List']];
  return `<div class="tabs ${['schedule','my-schedule'].includes(selected)?'schedule-tabs':['list','my-task'].includes(selected)?'task-list-tabs':''}" role="tablist" aria-label="Task workspace">${tabs.map(([id,label])=>button(label,'manager-tab','',`id="manager-tab-${id}" role="tab" aria-selected="${selected===id}" aria-controls="task-manager-content" data-manager-tab="${id}" data-no-translate`)).join('')}</div>`;
}
function missingWorkspaceParent() {
  if(state.route[0]!=='project')return null;
  const {project,plan,task}=context();
  if(!project)return '#/dashboard';
  if(state.route[2]==='plan'&&!plan)return path(project)+'/plans';
  if(state.route[4]==='task'&&!task)return path(project,plan);
  return null;
}
document.addEventListener('contextmenu',event=>{
 if(event.target.closest('#plan-case-list,body.repository-page #repository-table :is([data-repository-id],[data-folder-node])'))event.preventDefault();
});

async function draw() {
  saveFolderExpansions();
  const parent=missingWorkspaceParent();
  if(parent){location.replace(parent);return;}

  const generation=++state.generation; const workspace=$('#workspace'); workspace.setAttribute('aria-busy','true');
  const section=state.route[0]||'dashboard'; document.body.classList.toggle('execution-workspace',section==='execution'||state.route[2]==='execution'); document.body.classList.toggle('repository-page',section==='repository'); $$('.global-nav a').forEach(a=>a.toggleAttribute('aria-current',a.dataset.section===(section!=='execution'&&context().task?'tasks':section==='project'?'projects':section))); $$('.global-nav [aria-current]').forEach(a=>a.setAttribute('aria-current','page'));

  const {project,plan,task}=context(); document.body.classList.toggle('plan-workspace',Boolean(plan&&!task));document.body.classList.toggle('plan-list-workspace',section==='project'&&(['plans','test-plans'].includes(state.route[2])||(plan&&!task)));let html;
  if(task&&state.route[0]!=='execution'&&state.route[2]!=='execution') Object.assign(task, await api(`/api/tasks/${task.id}/summary`));
  if(generation!==state.generation)return;
  if(section==='execution') html=await executionPage();
  else if(section==='tasks') html=await taskManagementPage(); else if(section==='repository') html=await repositoryPage(); else if(section==='settings') html=empty('Choose a Task','Connection settings belong to each Task. Open a Task and select Connection settings.'); else if(section==='project'&&!project || state.route[2]==='plan'&&!plan || state.route[4]==='task'&&!task) html=empty('Workspace not found','This item may have been deleted. Choose an existing Project from the navigator.','<a href="#/dashboard">Go to Projects</a>');
  else if(project&&state.route[2]==='execution') html=await executionPage(project);
  else if(project&&['plans','test-plans'].includes(state.route[2])) html=await planEditorList(project,plan);
  else if(project&&state.route[2]==='reports') html=reportPage(project);
  else if(project&&(!state.route[2]||['info','reports','bugs'].includes(state.route[2]))) html=await projectSectionPage(project); else if(task) html=await taskPage(project,plan,task); else if(plan) html=await planEditorList(project,plan); else html=projectPage(project);
  if(task)state.taskInfoPath=TaskManagement.infoLink(task);
  if(generation!==state.generation)return;
  const previousList=workspace.querySelector('.execution-case-scroll');
  const previousTask=previousList?.closest('[data-execution-task-id]')?.dataset.executionTaskId;
  const listTop=previousList?.scrollTop, listLeft=previousList?.scrollLeft;
  const oldPane=$('.execution-log-pane',workspace),oldPreview=executionLogPreview;
  const logOutput=oldPane?.querySelector('[data-execution-live]');
  const logTop=logOutput?.scrollTop,logLeft=logOutput?.scrollLeft;
  const paneFocus=oldPane?.contains(document.activeElement)?document.activeElement:null;
  workspace.innerHTML=section==='project' && project && ['info','reports','bugs'].includes(state.route[2]||'info') ? projectPicker(project)+html : html;
  bindCaseCommandBar(workspace.querySelector('.case-command-bar'));
  bindPlanPickers(workspace.querySelector('.plan-workspace-head'));
  planCommandResize.disconnect();
  const searchLine=workspace.querySelector('#plan-command-bar .plan-search-line');
  if(searchLine)planCommandResize.observe(searchLine);
  const newPane=$('.execution-log-pane',workspace);
  if(newPane&&oldPane&&oldPane.dataset.executionTaskId===newPane.dataset.executionTaskId)newPane.replaceWith(oldPane);
  if(previousTask){
    const list=workspace.querySelector('.execution-case-scroll');
    if(list?.closest('[data-execution-task-id]')?.dataset.executionTaskId===previousTask){
      list.scrollTop=listTop;
      list.scrollLeft=listLeft;
    }
  }
  restoreMixedExecutionChecks(workspace);
  if($('.execution-monitor',workspace)){
    executionMonitor(context().task);
    refreshExecutionPeers();
  }
  syncExecutionPreview(context().task);
  if(state.pendingResponse&&$('#execution-panel')){
    const {id,caseId}=state.pendingResponse;state.pendingResponse=null;
    focusRequest(id,caseId).catch(e=>toast(e.message,true));
  }
  if(logOutput?.isConnected&&oldPreview===executionLogPreview){logOutput.scrollTop=logTop;logOutput.scrollLeft=logLeft;if(paneFocus?.isConnected)paneFocus.focus({preventScroll:true});}
  sizePlanColumns(); workspace.setAttribute('aria-busy','false'); drawTree();
  if(state.importSource)renderImportWorkspace();
  // Bind after showModal so its automatic focus doesn't discard a copied selection.
  for(const field of $$('#plan-search, .repository-tools #repository-search',workspace)){
    for(const type of ['focus','click','input'])field.addEventListener(type,clearSelectionForSearch);
  }
  if ($('#task-manager-form',workspace)) TaskManagement.bindForm(state.taskOptions||[],api);
  if(project&&state.route[2]==='plans'&&state.panel==='manager-new'){
    const form=$('#task-manager-form'),type=form.elements.task_type,selector=form.elements.project_id;
    [...type.options].forEach(option=>{if(option.value!=='Plan')option.remove();});
    type.value='Plan';type.dispatchEvent(new Event('change',{bubbles:true}));
    [...selector.options].forEach(option=>{if(option.value!==project.id)option.remove();});
    selector.value=project.id;selector.dispatchEvent(new Event('change',{bubbles:true}));
  }
  TaskManagement.bindSchedule(api,draw,toast);
  ProjectInformationUI.bind();
  bindTaskInfoForm();
  bindReportSelection();
  syncCaseSelections();
  if(plan&&!task) await loadCase();
  if(state.panel && $('#name-form input')) $('#name-form input').focus();
}
function discard() { if(!closeExecutionDialog())return false;return (!state.dirty || window.confirm('Discard unsaved changes?'))&&CaseWindows.confirmDiscard(); }
async function navigate() {
  if(state.restoringHash){state.restoringHash=false;return;}
  if (!await TaskInfoDrawer.leave()) {state.restoringHash=true;location.hash=previousHash;return;}
  if(location.hash==='#/tasks/my-task')history.replaceState(null,'','#/tasks/list');
  if(!discard()){state.restoringHash=true;location.hash=previousHash;return;}
  CaseWindows.closeAll(true);
  if(planCaseDialog&&!planCaseDialog.requestClose()){state.restoringHash=true;location.hash=previousHash;return;}
  if(!state.reportBusy)$('#report-compose-dialog')?.close();
  state.managerTab=state.nextManagerTab||(location.hash==='#/tasks/list'?'list':location.hash==='#/tasks/my-task'?'my-task':location.hash==='#/tasks/my-schedule'?'my-schedule':location.hash.startsWith('#/tasks/info/')?'info':'schedule');state.nextManagerTab=null;
  state.taskInfoEditor=null;state.taskInfoId=null;
  state.infoEditing=false;state.projectImport=null;state.projectInformation=null;state.infoCollapsed=new Set();state.infoSection='spec';
  previousHash=location.hash||'#/dashboard'; state.route=previousHash.slice(2).split('/').map(decodeURIComponent); state.panel=null;state.dirty=false;state.definition=null;state.caseId=null;state.planSearch='';state.planCollapsed=new Set();state.planFolder=null;state.planRename=null;state.planTargetFolder=null;state.importSource=null;state.repositoryPreviewId=null;state.repositoryDefinition=null;document.body.classList.toggle('repository-page',state.route[0]==='repository');
  if(state.route[0]==='repository')state.repoSearch='';
  const infoId = state.route[0] === 'tasks' && state.route[1] === 'info' ? state.route[2] : null;
  if (infoId) {
    history.replaceState(null,'','#/tasks/list');previousHash='#/tasks/list';state.route=['tasks','list'];state.managerTab='list';
  }
  if(state.route[0]==='project'&&state.route[2]==='execution'){location.replace('#/execution');return;}
  if(state.route[0]==='project'&&state.route[4]==='task'&&state.route[6]==='info'){location.replace('#/tasks/info/'+encodeURIComponent(state.route[5]));return;}
  $('#workspace').innerHTML='<div class="loading">Loading workspace…</div>';
  $('#workspace').setAttribute('aria-busy','true');
  await refresh(false);
  if(state.route[0]==='projects'){location.replace(projectEntryRoute());return;}
  state.tab=state.route[4]==='task'?'settings':'cases'; const {task}=context(); state.scope=new Set(task?.testcases.map(c=>c.id)||[]);
  state.panel=state.nextPanel||null;state.nextPanel=null;
  document.body.classList.remove('nav-open');await draw();
  if (infoId) await TaskInfoDrawer.open(infoId);
}
async function confirmDelete(title,message,itemName) {
  if(confirmationPending)return false;confirmationPending=true;
  $('#confirm-title').textContent=title;$('#confirm-message').textContent=message;if(itemName){const name=document.createElement('strong');name.dataset.noTranslate='';name.textContent=itemName;$('#confirm-message').prepend(name,document.createElement('br'));}const dialog=$('#confirm-dialog');dialog.returnValue='';dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener('close',()=>{const answer=dialog.returnValue==='confirm';confirmationPending=false;resolve(answer);},{once:true}));
}
function download(name, content, type='text/plain') { const url=URL.createObjectURL(new Blob([content],{type})); const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
function currentSettings(form=$('#case-form'),metadata=state.definition.metadata) { return Object.fromEntries(Object.entries(metadata.parameters||{}).map(([key,spec])=>{const field=form.elements.namedItem('p:'+key);return [key,spec.type==='boolean'?field.checked:['integer','number'].includes(spec.type)?Number(field.value):field.value];})); }
function planUpdatePreviewItem(item,index){
 const version=(label,stamp)=>'<div><dt>'+label+'</dt><dd class="timestamp" title="'+escape(stamp)+'">'+escape(TaipeiTime.format(stamp))+'</dd></div>';
 const diffId='plan-update-diff-'+index;
 return '<section class="replacement-item" data-version-preview-case="'+escape(item.id)+'"><h3 data-no-translate>'+escape(item.name)+'</h3>'+
   (item.new_name!==item.name?'<p>New Plan name · <strong data-no-translate>'+escape(item.new_name)+'</strong></p>':'')+
   '<dl class="replacement-versions">'+version('Plan version',item.plan_modified)+version('Repository version',item.repository_modified)+'</dl>'+
   (item.change_summary?.length?'<ul>'+item.change_summary.map(note=>'<li>'+escape(note)+'</li>').join('')+'</ul>':'')+
   (item.diff?diffButton(diffId)+'<pre class="case-source-code" id="'+diffId+'" data-no-translate hidden>'+escape(item.diff)+'</pre>':'<p>No source differences.</p>')+'</section>';
}
async function openPlanVersionCheck(plan){
 const dialog=repoDialog('Check Case Version · '+plan.name,'<p role="status">Checking…</p><div data-candidate></div>',
   '<button type="button" data-version-back hidden>Back</button><button type="button" class="primary" data-version-preview disabled>Preview</button>'+
   '<button type="button" class="primary" data-version-confirm hidden>Update</button>'+button('Close','repo-close'));
 const body=dialog.querySelector('[data-candidate]'),status=dialog.querySelector('[role=status]'),error=dialog.querySelector('[role=alert]');
 const preview=dialog.querySelector('[data-version-preview]'),confirm=dialog.querySelector('[data-version-confirm]');
 const back=dialog.querySelector('[data-version-back]'),close=dialog.querySelector('[data-action=repo-close]');
 const url='/api/plans/'+encodeURIComponent(plan.id),selected=new Set();
 let cases=[],updates=new Map(),review=null,busy=false,saving=false;
 const current=()=>dialog.open&&context().plan?.id===plan.id;
 const caseLabel=n=>n===1?'1 Case':n+' Cases';
 function sync(){
   const locked=Boolean(context().plan?.locked),all=body.querySelector('[data-version-select-all]');
   if(all){
     all.checked=updates.size>0&&selected.size===updates.size;
     all.indeterminate=selected.size>0&&!all.checked;
     all.disabled=busy||locked||!updates.size;
   }
   for(const check of body.querySelectorAll('[data-version-case]')){
     check.checked=selected.has(check.dataset.versionCase);check.disabled=busy||locked;
   }
   preview.hidden=Boolean(review);preview.disabled=busy||locked||!selected.size;
   confirm.setAttribute('aria-busy',String(saving));confirm.hidden=back.hidden=!review;confirm.disabled=busy||locked||!review;back.disabled=busy;
   close.disabled=saving;
   status.textContent=saving?'Updating…':busy?'Checking versions…':locked?'This Plan is locked during execution.':
     review?'Review updates for '+caseLabel(review.length)+'.':caseLabel(selected.size)+' selected';
 }
 function selectionTable(){
   review=null;
   const rows=cases.map(c=>{
     const input=updates.has(c.id)?'<input type="checkbox" data-version-case="'+escape(c.id)+'" aria-label="Select '+escape(c.name)+'">':'';
     const pending=c.status==='Repository update available'?(c.history_complete?' · '+c.pending_count+' pending':' · Earlier changes not fully recorded'):'';
     return '<tr><td>'+input+'</td><td data-no-translate>'+escape(c.name)+'</td><td class="timestamp">'+escape(TaipeiTime.format(c.plan_modified))+'</td><td class="timestamp">'+escape(TaipeiTime.format(c.repository_modified))+'</td><td>'+escape(c.status+pending)+'</td></tr>';
   });
   body.innerHTML=rows.length?'<table class="plan-version-table"><thead><tr><th><label><input type="checkbox" data-version-select-all> Select all</label></th><th>Test Case</th><th>Plan modified</th><th>Repository modified</th><th>Status</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>':'<p>This Plan has no Test Cases.</p>';
   body.scrollTop=0;sync();
 }
 async function check(){
   const rows=await api(url+'/case-versions');
   if(!current())return;
   cases=rows;
   updates=new Map(rows.filter(c=>['Repository update available','Repository name update available'].includes(c.status)).map(c=>[c.id,c]));
   for(const id of selected)if(!updates.has(id))selected.delete(id);
   state.planVersionCheck={planId:plan.id,updates};
   $('#plan-case-list').innerHTML=planCaseTable(context().plan);
   syncCaseSelections();selectionTable();
 }
 body.onchange=event=>{
   const check=event.target;
   if(busy||review)return;
   if(check.hasAttribute('data-version-select-all')){
     selected.clear();if(check.checked)for(const id of updates.keys())selected.add(id);
   }else if(check.hasAttribute('data-version-case')){
     if(check.checked)selected.add(check.dataset.versionCase);else selected.delete(check.dataset.versionCase);
   }
   sync();
 };
 body.onclick=toggleDiff;
 dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
 back.onclick=()=>{error.textContent='';selectionTable();preview.focus();};
 async function recover(problem){
   if(!current())return;
   review=null;
   try{await check();error.textContent=problem.message;}
   catch(e){selected.clear();cases=[];updates.clear();body.textContent='';error.textContent=e.message;}
 }
 function requestItem({id,repository_id,case_note,plan_modified,repository_modified}){
   return {id,repository_id,case_note,plan_modified,repository_modified};
 }
 preview.onclick=async()=>{
   if(busy||!selected.size)return;
   const items=cases.filter(c=>selected.has(c.id)).map(requestItem);
   busy=true;error.textContent='';sync();
   try{
     const result=await api(url+'/repository-updates/preview','POST',{items});
     if(!current())return;
     review=result.items;body.innerHTML=review.map(planUpdatePreviewItem).join('');body.scrollTop=0;
     const replacing=review.some(item=>item.plan_modified!==item.repository_modified);
     confirm.classList.toggle('danger',replacing);confirm.classList.toggle('primary',!replacing);
     confirm.textContent=(replacing?'Replacen':'Update')+' · '+caseLabel(review.length);
   }catch(e){await recover(e);}
   finally{busy=false;sync();if(current()&&review)(confirm.classList.contains('danger')?close:back).focus();}
 };
 confirm.onclick=async()=>{
   if(busy||!review)return;
   busy=saving=true;error.textContent='';sync();
   const items=review.map(item=>({...requestItem(item),preview_token:item.preview_token}));
   try{
     await api(url+'/repository-updates/confirm','POST',{items,confirm:true});
   }catch(e){saving=false;await recover(e);busy=false;sync();return;}
   for(const item of items)updates.delete(item.id);
   dialog.close();toast(caseLabel(items.length)+' updated.');
   try{await refresh();}catch(e){toast(e.message,true);}
 };
 busy=true;sync();
 try{await check();}catch(e){error.textContent=e.message;}
 finally{busy=false;sync();}
}
async function doAction(action, element) {
  if(action==='view-standard-history')return openCaseTimeline(element.dataset.id,element.dataset.through);
  if(action.startsWith('repo-'))return repositoryOperation(action,element);
  const {project,plan,task}=taskFormContext();
  if(!executionElementMatches(element))return;
  const settingsMenu=element.closest('#execution-settings-menu');
  const opener=settingsMenu ? $('[popovertarget="execution-settings-menu"]') : element;
  if(settingsMenu){settingsMenu.hidePopover();opener.focus({preventScroll:true});}
  if(action==='plan-case-versions')return openPlanVersionCheck(plan);
  if(action==='update-plan-case'){
    const checked=state.planVersionCheck;
    const item=checked?.planId===plan.id&&checked.updates.get(element.dataset.id);
    if(!item)return;
    const history=await api('/api/plans/'+encodeURIComponent(plan.id)+'/testcases/'+encodeURIComponent(item.id)+'/history');
    const latest=history.entries.at(-1);
    if(history.case_note!==item.case_note||history.adopted!==item.plan_modified||latest?.modified_at!==item.repository_modified||latest.deleted_at){
      throw Error('The versions changed. Run Check Case Version again.');
    }
    const newName=latest.name+(item.case_note?'_'+item.case_note:'');
    const rename=item.name!==newName?`<p>Plan name: ${escape(item.name)} → ${escape(newName)}</p>`:'';
    const prompt=item.status==='Repository name update available'?'Update this Plan copy to the Repository name?':'Replace this Plan copy with the Repository version?';
    const body=`<h3>${escape(item.name)}</h3><p>${prompt}</p>${rename}<p class="timestamp">Plan Version: ${escape(TaipeiTime.format(item.plan_modified))}<br>Rep. Version: ${escape(TaipeiTime.format(item.repository_modified))}</p><div data-update-history></div>`;
    const dialog=planOperationDialog('Update Test Case',body,item.status==='Repository name update available'?'Update':'Replace',item.status==='Repository name update available'?'primary':'danger',async()=>{
      await api('/api/plans/'+encodeURIComponent(plan.id)+'/testcases/'+encodeURIComponent(item.id)+'/repository-update','POST',{
        confirm:true,repository_id:item.repository_id,case_note:item.case_note,plan_modified:item.plan_modified,repository_modified:item.repository_modified
      });
      checked.updates.delete(item.id);
      toast('Test Case updated.');
    });
    renderCaseTimeline(dialog.querySelector('[data-update-history]'),item.repository_id,history.entries,history);
    return;
  }
  if(action==='edit-case-note'||action==='duplicate-case-config'){
    const tc=plan.testcases.find(c=>c.id===element.dataset.id);
    if(!tc||plan.locked)return;
    const duplicate=action==='duplicate-case-config';
    const body=`<p data-no-translate>${escape(tc.tc_name)}</p><label class="field"><span>Name Suffix</span><input maxlength="255" data-allow-empty value="${escape(tc.case_note||'')}"></label>`;
    return planOperationDialog(duplicate?'Copy Case':'Edit Name Suffix',body,duplicate?'Copy':'Save',duplicate?'plan-create':'plan-edit',async note=>{
      const result=await api('/api/plans/'+encodeURIComponent(plan.id)+'/testcases/'+encodeURIComponent(tc.id)+'/configuration','POST',
        {case_note:note,duplicate,settings_revision:tc.settings_revision});
      state.planVersionCheck=null;
      state.planStepFocus=result.id;
      if(duplicate){
        const selection=planSelectionState(),key='case:'+result.id;
        selection.items.clear();
        selection.items.add(key);
        selection.anchor=key;
        if(state.planSearch&&!KeywordSearch.matches(sourceSearchText({...tc,tc_name:result.tc_name}),state.planSearch)){
          state.planSearch='';
          expandParentFolders(tc.folder_id,plan);
        }
      }
      return result.id;
    },duplicate?id=>revealCreatedRow(id,'data-plan-case'):undefined);
  }
  if(action==='plan-case-history'&&element.dataset.id)return openCaseTimeline(element.dataset.id,element.dataset.through);
  if(action==='plan-history')return showCaseHistory(plan);
  if(action==='task-info-tab'){
    const selected=element.dataset.taskInfoTab;
    if($('#task-manager-form')&&['content','notes'].includes(selected)){state.taskInfoTab=selected;applyTaskInfoTab();return;}
    if(!discard())return;state.dirty=false;state.panel=null;state.taskInfoEditor=null;state.taskInfoTab=selected;await draw();$('#task-info-tab-'+selected)?.focus();return;
  }
  if(action==='task-info-edit'){
    state.taskInfoEditor=state.taskInfoTab;state.dirty=false;
    if(state.taskInfoTab==='scope'){const summary=await api('/api/tasks/'+encodeURIComponent(task.id)+'/summary');state.scope=new Set(summary.testcases.map(c=>c.id));}
    await draw();return;
  }
  if(action==='task-info-cancel'){
    if(!discard())return;state.dirty=false;state.taskInfoEditor=null;state.panel=null;await draw();return;
  }
  if(action==='dismiss-import-result'){state.projectImportResult=null;await draw();return;}
  if(action==='project-create-mode'||action==='project-create-back'){if(!discard())return;state.dirty=false;state.projectImport=null;state.projectCreateMode=action==='project-create-back'?null:element.dataset.mode;await draw();return;}
  if(action==='info-section'){ProjectInformationUI.capture(state.projectInformation.document);state.infoSection=element.dataset.section;await draw();if(state.dirty&&$('#save-state'))$('#save-state').textContent='Unsaved changes';return;}
  if(action==='info-toggle-category'){const group=document.getElementById(element.getAttribute('aria-controls'));state.infoCollapsed??=new Set();const closed=!group.hidden;group.hidden=closed;element.setAttribute('aria-expanded',String(!closed));closed?state.infoCollapsed.add(element.dataset.id):state.infoCollapsed.delete(element.dataset.id);return;}
  if(action==='info-edit'){state.infoEditing=true;state.infoOriginal=structuredClone(state.projectInformation);await draw();return;}
  if(action==='info-cancel'){if(!discard())return;state.projectInformation=state.infoOriginal;state.infoEditing=false;state.dirty=false;await draw();return;}
  if(action==='info-add-sku'||action==='info-remove-sku'){
    if(!state.infoEditing)return;
    const record=state.projectInformation;ProjectInformationUI.capture(record.document);
    if(action==='info-add-sku'){
      if(record.document.skus.length>=32){toast('At most 32 SKUs are supported.',true);return;}
      let number=record.document.skus.length+1;while(record.document.skus.some(s=>s.name===`SKU ${number}`))number++;
      record.document.skus.push({id:crypto.randomUUID(),name:`SKU ${number}`});state.dirty=true;
    }else{
      const sku=record.document.skus.find(s=>s.id===element.dataset.id);if(!sku)return;
      if(project.plans.some(p=>p.sku_id===sku.id))throw Error('Reassign the Plan before removing its SKU.');
      if(!await confirmDelete('Remove SKU?','Remove this SKU and its specification values from project information?',sku.name))return;
      record.document.skus=record.document.skus.filter(s=>s.id!==sku.id);record.document.categories.forEach(c=>c.items.forEach(i=>delete i.sku_values[sku.id]));state.dirty=true;
    }
    await draw();if(state.dirty)$('#save-state').textContent='Unsaved changes';
  } else if(action==='choose-project'){
    const selected=state.projects.find(p=>p.id===element.dataset.projectId);if(!selected)return;
    const section=['info','plans','execution','reports','bugs'].includes(state.route[2])?state.route[2]:'plans';
    closeProjectPicker();
    location.hash=path(selected)+'/'+section;
  } else if(action==='manager-tab'){
    if(!discard())return;
    state.dirty=false;state.panel=null;state.managerTab=element.dataset.managerTab;
    if(state.managerTab==='info'&&state.taskInfoPath&&!task){location.hash=state.taskInfoPath;return;}
    if(state.managerTab!=='info'){const target=state.managerTab==='list'?'#/tasks/list':state.managerTab==='my-task'?'#/tasks/my-task':state.managerTab==='my-schedule'?'#/tasks/my-schedule':'#/tasks';if(location.hash!==target){location.hash=target;return;}}
    await draw();
    $(`#manager-tab-${state.managerTab}`)?.focus();
  } else if(action==='resort-plan-folder'||action==='resort-repository-folder'){
    if(!discard())return;
    element.disabled=true;
    try{
      if(action==='resort-plan-folder')await api(`/api/plans/${plan.id}/testcases/resort`,'POST',{folder_id:element.dataset.id||null});
      else await api(`/api/repository/folders/${element.dataset.id}/resort`,'POST',{});
      state.dirty=false;await refresh();toast('Folders and Test Cases sorted.');
    }finally{element.disabled=false;}
  } else if(action==='new-task'){
    if(!discard())return;await TaskInfoDrawer.open(null);
  } else if(action==='manager-new'||action==='manager-edit'){
    if(!discard())return;await TaskInfoDrawer.open(action==='manager-edit'?element.dataset.id:null);
  } else if(action==='tab'){if(!discard())return;state.dirty=false;state.tab=element.dataset.tab;state.panel=null;await draw();}
  else if(action==='close-panel'){if(!discard())return;state.dirty=false;state.panel=null;await draw();}
  else if(action==='new-plan'||action==='edit-plan'){
    if(!discard())return;state.dirty=false;
    element.disabled=true;
    try{
      const options=(await api('/api/tasks/options')).projects.find(p=>p.id===project.id);
      const editing=action==='edit-plan',current=editing?options.plans.find(p=>p.id===plan?.id):null;
      if(editing&&(!current||current.locked))throw Error('Plan is unavailable for editing.');
      const available=options.skus.filter(s=>!options.plans.some(p=>p.id!==current?.id&&p.sku_id===s.id)||s.id===current?.sku_id);
      const target=available.find(s=>s.id===element.dataset.skuId);
      if(!editing&&!target)throw Error('Choose an available SKU first. Reload if it has changed.');
      const form=$('#plan-create-form'),selector=$('#plan-create-sku'),name=$('#plan-create-name');
      form.reset();form.dataset.projectId=project.id;form.dataset.planId=current?.id||'';
      form.dataset.originalSku=current?.sku_id||'';
      form.dataset.skuId=target?.id||'';
      $('#plan-create-title').textContent=editing?'Edit Plan':'Create Plan';
      $('#plan-owner').textContent=editing?project.name:project.name+' / '+target.name;
      const submit=form.querySelector('[type=submit]');
      submit.classList.toggle('plan-edit',editing);submit.classList.toggle('plan-create',!editing);
      submit.textContent=editing?'Save':'Create';
      selector.replaceChildren(...available.map(sku=>{
        const option=new Option(sku.name,sku.id);option.setAttribute('data-no-translate','');return option;
      }));
      if(editing&&!available.some(s=>s.id===current.sku_id)){
        selector.prepend(new Option('Unassigned',current.sku_id||''));
      }
      selector.value=current?.sku_id||target?.id||'';
      $('#plan-create-sku-field').hidden=!editing;
      selector.disabled=!editing;selector.required=false;
      form.dataset.originalLabel=selector.selectedOptions[0]?.textContent||'Unassigned';
      name.value=editing?current.name:normalizedPlanName(target.full_name);
      name.disabled=false;
      $('#plan-create-error').textContent='';$('#plan-create-dialog').showModal();
      name.focus();if(!editing)name.select();
    }finally{element.disabled=false;}
  }
  else if(action==='cancel-create-plan'){if(!state.creatingPlan){$('#plan-create-dialog').close();state.dirty=false;}}
  else if(action==='delete-project'){
    if(!discard())return;
    const selected=state.projects.find(p=>p.id===element.dataset.id);if(!selected)return;
    if(!await confirmDelete('Delete Project?','This permanently deletes the Project and all its Plans, Test Cases, Tasks and current results. Repository Test Cases are kept.',selected.name))return;
    element.disabled=true;
    try{
      await api('/api/delete_project','POST',{project:selected.name});
      if(localStorage.getItem('bmc-last-project')===selected.id){localStorage.removeItem('bmc-last-project');localStorage.removeItem('bmc-last-project-route');}
      if(state.taskInfoPath?.startsWith(path(selected)+'/'))state.taskInfoPath=null;
      state.dirty=false;state.panel=null;await refresh();toast('Project deleted.');
    }finally{element.disabled=false;}
  }
  else if(['new-project','new-task','rename-project','rename-plan','rename-task','new-folder','add-repository','import-python'].includes(action)){if(!discard())return;state.dirty=false;if(action==='new-project'){state.projectCreateMode=null;state.projectImport=null;state.projectImportResult=null;}if(action==='new-project'&&state.route[0]!=='dashboard'){state.nextPanel=action;location.hash='#/dashboard';return;}if(action==='add-repository')state.repositoryAddSearch='';state.panel=action;state.tab='cases';await draw();}
  else if(action==='select-case'){if(!discard())return;state.generation++;state.dirty=false;state.caseId=element.dataset.id;$$('.case-row').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===state.caseId)));await loadCase();}
  else if(action==='select-result'){state.caseId=element.dataset.id;if(state.route[0]==='execution'||project&&state.route[2]==='execution')executionView(project).cases[task.id]=state.caseId;await draw();}
  else if(action==='report-select'){state.reportSelecting=!state.reportSelecting;state.reportSelection=null;state.reportError='';await draw();}
  else if(action==='report-plan-toggle'){state.reportExpanded??=new Set();state.reportExpanded.has(element.dataset.id)?state.reportExpanded.delete(element.dataset.id):state.reportExpanded.add(element.dataset.id);await draw();}
  else if(action==='report-matrix'){state.reportExpanded??=new Set();state.reportMatrices??=new Set();state.reportExpanded.add(element.dataset.id);state.reportMatrices.has(element.dataset.id)?state.reportMatrices.delete(element.dataset.id):state.reportMatrices.add(element.dataset.id);await draw();}
  else if(action==='report-generate'){openReportComposer(project);}
  else if(action==='toggle-plan-matrix'){state.expandedPlans??=new Set();const id=element.dataset.id;state.expandedPlans.has(id)?state.expandedPlans.delete(id):state.expandedPlans.add(id);const expanded=state.expandedPlans.has(id);element.setAttribute('aria-expanded',String(expanded));element.closest('tr').nextElementSibling.hidden=!expanded;}
  else if(action==='toggle-repository-folder'){
    const searching=state.panel==='add-repository'&&state.repositoryAddSearch?.trim();
    const collapsed=searching?state.repositoryAddSearchCollapse:state.repositoryCollapsed;
    if(!collapsed.delete(element.dataset.id))collapsed.add(element.dataset.id);
    if(!searching)saveFolderExpansions();
    await draw();
  }
  else if(action==='plan-selection-delete'){
    if(plan.locked||state.importBusy||!canDeletePlanSelection()||!discard())return;
    const selection=planSelectionData();if(!selection.folder_ids.length&&!selection.case_ids.length)return;
    return deleteSelectionDialog({title:'Delete selected items from Plan?',selection,folders:plan.folders,
      cases:plan.testcases,caseName:c=>c.tc_name,tasks:plan.tasks,
      save:async(reason,choice)=>{
        await api('/api/plans/'+plan.id+'/items/remove','POST',{...selection,confirm:true,acknowledgement:true,keep_cases:choice!=='delete',reason});
        planSelection().clear();state.caseId=null;state.dirty=false;
      }});
  }
  else if(action==='repository-batch-delete')return repositoryOperation('repo-delete');
  else if(action==='rename-repository-folder'){
    const folder=state.repositoryFolders.find(f=>f.id===element.dataset.id);
    if(!folder||folder.is_root||!discard())return;
    state.dirty=false;state.repositoryFolder=folder.id;state.repositoryRename=folder.id;state.panel=null;
    await draw();const input=$('.repository-rename');input?.focus();input?.select();
  }
  else if(action==='rename-plan-folder'){
    if(plan.locked||state.importBusy||!discard())return;
    const folder=plan.folders.find(f=>f.id===element.dataset.id);if(!folder)return;
    planOperationDialog('Rename folder',`<label class="field"><span>Folder name</span><input maxlength="100" required value="${escape(folder.name)}"></label>`,
      'Rename','plan-edit',name=>api('/api/folders/'+encodeURIComponent(folder.id),'PATCH',{name}));
  }
  else if(action==='select-repository-folder'){
    state.repositoryRename=null;state.repositoryFolder=element.dataset.id;state.repositoryDefinition=null;if(state.route[0]==='repository')state.panel=null;await draw();
  }
  else if(action==='select-plan-folder'){
    if(!discard())return;state.dirty=false;
    state.planFolder=element.dataset.id;state.planRename=null;$('#plan-case-list').innerHTML=planCaseTable(plan);syncCaseSelections();
  }
  else if(action==='show-plan-preview'){
    state.planPreviewMode=element.dataset.previewMode;
    await refreshPlanSteps(plan,planSelection());
  }
  else if(['plan-case-parameters','plan-case-source'].includes(action)){await openPlanCaseDialog(plan,element.dataset.id,action==='plan-case-source');}
  else if(action==='close-plan-case'){if(!discard())return;state.dirty=false;state.caseId=null;await draw();}
  else if(action==='choose-import-source'){
    const selection=[...planSelection()];
    if(plan.locked||selection.length!==1||!selection[0].startsWith('folder:')||!discard())return;
    state.importTargetId=selection[0].slice(7);
    const folder=plan.folders.find(f=>f.id===state.importTargetId);
    state.importTargetPath=planFolderLocation(plan,folder);
    state.dirty=false;element.disabled=true;
    state.importReturnScrollTop=$('#plan-case-list>.repository-scroll')?.scrollTop??0;
    renderImportWorkspace();
    try{await loadImportSource('repository');}
    catch(error){$('#plan-import-workspace-dialog [data-import-loading]')?.remove();throw error;}
    finally{element.disabled=false;}
  }
  else if(action==='submit-picked-cases')await submitPickedCases(plan);
  else if(action==='cancel-import-conflicts')$('#import-conflict-dialog').close();
  else if(action==='cancel-import-source')$('#plan-import-dialog').close();
  else if(action==='close-import-source'){if(state.importBusy){toast('Wait for the current import to finish.',true);return;}await closeImportWorkspace();}
  else if(action==='toggle-import-folder'){
    const id=element.dataset.id,searching=Boolean(state.importSearch?.trim());
    const collapsed=searching?state.importSearchCollapse.ids:state.importCollapsed;
    if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
    if(!searching)saveFolderExpansions();
    redrawFolderList($('#import-source-list'),importSourceTable());
    document.querySelector(`#import-source-list [data-action="toggle-import-folder"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  }
  else if(action==='plan-add-cases'){if(!discard())return;state.dirty=false;state.planTargetFolder=element.dataset.id||null;state.repositoryAddSearch='';state.panel='add-repository';await draw();}
  else if(action==='new-plan-folder'){
    if(!discard())return;state.dirty=false;
    const parent=element.dataset.id||null;
    const folder=plan.folders.find(f=>f.id===parent);
    const location=planFolderLocation(plan,folder);
    planOperationDialog('New folder',`<p>Location: ${escape(location)}</p><label class="field"><span>Folder name</span><input maxlength="100" required></label>`,
      'Create','plan-create',async name=>{
        const created=await api('/api/plans/'+plan.id+'/folders','POST',{name,parent_id:parent});
        selectCreatedFolder(created,plan);
        return created.id;
      },id=>revealCreatedRow(id,'data-plan-folder'));
  }
  else if(action==='new-repository-case'){
    if(state.repositoryImporting)return;
    const picker=$('#repository-file-picker');picker.multiple=true;picker.dataset.folderId=element.dataset.id;picker.value='';picker.click();
  }
  else if(action==='new-repository-folder'){
    const parent=state.repositoryFolders.find(folder=>folder.id===element.dataset.id);
    if(!parent)throw Error('Folder unavailable.');
    const form=$('#repository-create-folder-form');form.reset();delete form.dataset.planId;form.dataset.parentId=parent.id;
    updateCreateFolderControls(form);
    $('#repository-create-folder-location').textContent=parent.folder_path;
    $('#repository-create-folder-error').textContent='';$('#repository-create-folder-dialog').showModal();$('#repository-create-folder-name').focus();
  }
  else if(action==='cancel-repository-folder'){if(!state.repositoryCreatingFolder){$('#repository-create-folder-dialog').close();state.dirty=false;}}
  else if(action==='edit-repository-folder'){if(element.dataset.id)state.repositoryFolder=element.dataset.id;state.panel=action;await draw();}
  else if(action==='remove-repository-folder'){if(element.dataset.id)state.repositoryFolder=element.dataset.id;const selected=selectedRepositoryFolder();if(!await confirmDelete(`Remove folder: ${selected.name}?`,'This permanently deletes the folder, all subfolders and their Test Cases. Existing Plan copies remain independent.'))return;const result=await api(`/api/repository/folders/${selected.id}`,'DELETE',{confirm:true});state.repositoryFolder=result.parent_id;state.repositoryDefinition=null;state.panel=null;await draw();toast('Folder and contents deleted.');}
  else if(action==='add-repository-folder'){if(element.dataset.id)state.repositoryFolder=element.dataset.id;const result=await api(`/api/plans/${plan.id}/repository/folders/${state.repositoryFolder}`,'POST',{});await refresh();toast(`${result.added.length} Test Cases copied into ${result.folder_name}. ${result.skipped.length} existing/duplicate names skipped.`);}
  else if(action==='add-case'){await api(`/api/plans/${plan.id}/repository/testcases`,'POST',{repository_id:element.dataset.id,...(state.planTargetFolder?{folder_id:state.planTargetFolder}:{})});await refresh();toast('Test Case copied into this Plan.');}
  else if(action==='inspect-source'){const result=await api('/api/repository/inspect','POST',{source:$('#case-form').elements.source.value});const old=currentSettings();state.definition.metadata=result.metadata;const settings=Object.fromEntries(Object.entries(result.metadata.parameters||{}).map(([k,s])=>[k,k in old?old[k]:s.default]));$('#case-form .fields').innerHTML=parameterFields(result.metadata,settings);state.dirty=true;toast('Editable fields refreshed. Save to apply this adaptation.');}
  else if(action==='scope'){state.tab='scope';await draw();}
  else if(action==='scope-all'||action==='scope-none'){state.scope=new Set(action==='scope-all'?plan.testcases.filter(c=>c.script_kind==='single').map(c=>c.id):[]);state.dirty=true;await draw();}
  else if(action==='run'){await startExecutionCases(task,selectedExecutionIds(executionTree(task,plan)));}
  else if(action==='execution-select-none'){
    const {root}=executionTree(task,plan);
    await saveExecutionSelection(task,root.eligible.map(c=>[c.id,false]));
    syncExecutionControls();
  }
  else if(action==='execution-pin'){
    const view=executionView();
    if(!task)return;
    if(!view.pins.delete(task.id))view.pins.add(task.id);
    saveExecutionView();executionMonitor(task);
  }
  else if(action==='execution-switch')await switchExecutionTask(element.dataset.task);
  else if(action==='execution-matches')openExecutionMatches(element.dataset.task,element.dataset.result);
  else if(action==='execution-report-preview'){const tc=task?.testcases.find(c=>c.id===element.dataset.id);if(!tc)return;if(!closeExecutionDialog())return;await ReportPreview.open({taskId:task.id,caseId:tc.id,taskName:task.name,caseName:tc.tc_name,opener});}
  else if(action==='execution-connection'){await TaskInfoDrawer.open(task.id,'connection');}
  else if(action==='execution-dut-config'){await TaskInfoDrawer.open(task.id,'dut');}
  else if(['execution-scope','execution-parameters','execution-annotation'].includes(action)){await openExecutionDialog(action.slice(10),element.dataset.id,opener);}
  else if(action==='execution-attention')await focusRequest(element.dataset.task,element.dataset.case);
  else if(action==='execution-response'&&task?.prompt_id)await focusRequest(task.id,task.current_case_id);
  else if(action==='execution-safety')await openSafety(task);
  else if(action==='resume-batch')resumeManagedTask(task);
  else if(action==='stop'&&task?.execution_id)await stopManagedTask(task);
  else if(action==='execution-response'){if(state.prompt&&state.activeTask===task.id){syncExecutionPreview(task,streamActivity?.caseId);$('.execution-log-pane [name=value]')?.focus();}}
  else if(action==='resume'){const current=await api(`/api/tasks/${task.id}/execution`);runTask(task.id,current.testcase_ids,current.execution_token,current.session_id).catch(e=>toast(e.message,true));}
  else if(action==='stop'){const current=await api(`/api/tasks/${task.id}/execution`);await api(`/api/tasks/${task.id}/execution/stop`,'POST',{execution_token:current.execution_token});toast('Stop requested. Waiting for the running Test Case to finish.');}
  else if(action==='report'){element.disabled=true;try{const response=await fetch(`/api/tasks/${element.dataset.id}/report`);if(!response.ok){const err=await response.json();throw Error(err.error||'Report generation failed.');}const blob=await response.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`BMC_Test_Report_${element.dataset.id}.zip`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Task report generated.');}finally{element.disabled=false;}}
  else if(action==='delete-folder'){const impact=await api(`/api/folders/${element.dataset.id}/impact`);if(!await confirmDelete('Delete folder and contents?',`${impact.testcase_count} Test Case(s), ${impact.descendant_folder_count} child folder(s) and evidence in ${impact.affected_task_count} Task(s) will be deleted.`))return;await api(`/api/folders/${element.dataset.id}`,'DELETE',{confirm:true,acknowledgement:true});state.dirty=false;await refresh();toast('Folder and contents deleted.');}
  else if(['view-standard','view-parameters'].includes(action)){if(state.dirty&&!discard())return;state.dirty=false;const source=action==='view-standard';
    const id=element.dataset.id;
    const title=source?'View Python source':'Parameters · '+repositoryCaseReference(id).name;
    const loading=source?'<div class="repo-definition" role="status">Loading…</div>':'<p role="status">Loading…</p>';
    const dialog=repoDialog(title,loading);
    const previewRow=repoRows().find(row=>row.dataset.repositoryId===id);
    if(previewRow){
      previewRow.classList.add('case-preview-current');
      dialog.addEventListener('close',()=>previewRow.classList.remove('case-preview-current'),{once:true});
    }
    const body=dialog.querySelector(source?'.repo-definition':'.repo-view-content');
    try{
      const def=await api('/api/repository/testcases/'+encodeURIComponent(id));
      if(source){
        body.innerHTML='<h3>'+escape(def.name)+'</h3><pre class="case-source-code" data-no-translate>'+escape(def.source)+'</pre>';
      }else{
        const settings=Object.fromEntries(Object.entries(def.metadata.parameters||{}).map(([key,spec])=>[key,spec.default]));
        const fields=parameterFields(def.metadata,settings,true);
        dialog.classList.add('parameters-dialog');
        body.innerHTML=fields
          ? '<fieldset disabled><div class="fields">'+fields+'</div></fieldset>'
          : '<p>No parameters declared.</p>';
      }
    }catch(error){
      if(source)body.textContent=error.message;
      else{
        body.replaceChildren();
        dialog.querySelector('[role=alert]').textContent=error.message;
      }
    }
  }
  else if(action==='remove-standard'){
    if(!discard())return;const current=state.repository.find(c=>c.id===element.dataset.id);if(!current)return;
    if(!await confirmDelete(`Remove Test Case: ${current.name}?`,'Remove this Repository Test Case. Existing Plan copies, settings and Task evidence remain.'))return;
    await api(`/api/repository/testcases/${current.id}`,'DELETE',{confirm:true});
    if(state.repositoryDefinition?.id===current.id)state.repositoryDefinition=null;
    state.dirty=false;state.panel=null;await draw();toast('Repository Test Case removed.');
  }
  else if(action==='close-standard'){state.repositoryDefinition=null;await draw();}
  else if(action==='export-case'){const c=plan.testcases.find(c=>c.id===state.caseId);download(c.tc_name+'.json',JSON.stringify({script_kind:'single',tc_name:c.tc_name,base_name:c.base_name,case_note:c.case_note,source:state.definition.source,modified_at:c.modified_at,source_created_at:c.source_created_at,source_modified_at:c.source_modified_at,settings:state.definition.settings,folder_path:c.folder_path},null,2),'application/json');}
  else if(['delete-project','delete-case'].includes(action)) {
    const type=action.split('-')[1],tc=plan?.testcases.find(c=>c.id===state.caseId);const name=type==='project'?project.name:type==='task'?task.name:tc.tc_name;
    if(!await confirmDelete(`Delete ${type}: ${name}?`,type==='case'?'This deletes the Plan Test Case and its current results and logs from every Task in this Plan.':`This permanently deletes the ${type} and its contained items, including current test evidence.`))return;
    if(type==='project')await api('/api/delete_project','POST',{project_id:project.id,project:project.name,confirm:true});else await api(`/api/testcases/${tc.id}`,'DELETE',{confirm:true,acknowledgement:true});
    state.dirty=false;await refresh(false);if(type==='project')location.hash='#/dashboard';else await draw();toast('Deleted '+type+'.');
  }
}
async function submit(form) {
  if(!executionElementMatches(form))return;
 const {project,plan,task}=taskFormContext();const values=Object.fromEntries(new FormData(form));
 if(form.id==='project-create-form'){
   const automatic=form.dataset.mode==='auto',file=form.querySelector('#project-document')?.files[0];
   const name=automatic?'':(values.name||'').trim();if(!automatic&&!name)throw Error('Enter a name.');
   let imported;
   if(automatic&&!file)throw Error('Choose a requirements workbook.');
   if(automatic){if(!state.projectImport?.ready||state.projectImport.file!==file)throw Error('Wait for a valid document preview.');const review=projectImportSelection(form);if(!review)throw Error('Classify every column and confirm the review.');imported=await importProjectDocument(file,'',false,review);}
   else await api('/api/create_project','POST',{project:name});
   state.dirty=false;state.panel=null;state.projectImport=null;await refresh(false);if(automatic&&imported.projects.length>1){state.projectImportResult=imported.projects;await draw();return;}const created=state.projects.find(p=>automatic?p.id===imported.id:p.name===name);if(!automatic)state.editCreatedProject=created.id;location.hash=path(created)+'/info';return;
 }
 if(form.id==='project-information-form'){
   if(!state.infoEditing)return;
   ProjectInformationUI.capture(state.projectInformation.document);
   const saved=await api(`/api/projects/${project.id}/information`,'PUT',{revision:state.projectInformation.revision,document:state.projectInformation.document});
   Object.assign(state.projectInformation,saved);state.infoEditing=false;state.dirty=false;await refresh();toast('Project information saved.');return;
 }
 if(form.id==='task-manager-form'){
   const id=form.dataset.taskId;const setup={start_date:values.start_date,end_date:values.end_date,actual_start_date:values.actual_start_date,actual_end_date:values.actual_end_date,notes:values.notes,owner:values.owner,task_status:values.task_status||'New',...TaskManagement.metadataValues(form)};
   if(!setup.start_date||!setup.end_date)setup.task_status='Not Scheduled';
   if(setup.start_date&&setup.end_date&&setup.end_date<setup.start_date)throw Error('End date must be on or after start date.');
   if(id){
     const payload={setup,expected_idesign:JSON.parse(form.dataset.idesign||'{}'),expected_fw_package:JSON.parse(form.dataset.fwPackage||'[]'),expected_actual_start_date:form.dataset.actualStartDate||'',expected_actual_end_date:form.dataset.actualEndDate||'',expected_start_date:form.dataset.startDate||'',expected_end_date:form.dataset.endDate||'',expected_owner:form.dataset.owner||'TBD',expected_task_status:form.dataset.taskStatus||'New'};
     if(setup.actual_start_date!==payload.expected_actual_start_date||setup.actual_end_date!==payload.expected_actual_end_date||setup.start_date!==payload.expected_start_date||setup.end_date!==payload.expected_end_date||setup.task_status!==payload.expected_task_status){
       if(!values.history?.trim())throw Error('Enter History explaining the date or status change (1 to 4000 characters).');
       payload.history=values.history;
     }
     await api(`/api/tasks/${id}`,'PATCH',payload);
   }
   else{if(!form.dataset.nameReady)throw Error('Select Task Type, Project, SKU and Plan first.');await api('/api/tasks','POST',{task_type:values.task_type,project_id:values.project_id,sku_id:values.sku_id||null,plan_id:values.task_type==='Test'?values.plan_id:null,setup});}
   state.dirty=false;state.panel=null;await refresh();toast(id?'Task updated.':'Task created.');
 }else if(form.id==='plan-create-form'){
   if(state.creatingPlan)return;
   const targetProject=state.projects.find(p=>p.id===form.dataset.projectId);
   if(!targetProject)throw Error('Project not found.');
   const name=normalizedPlanName(values.name);
   form.elements.name.value=name;
   if(!name){form.elements.name.focus();throw Error('Enter a name.');}
   if(name.length>100)throw Error('Plan name must be 100 characters or fewer.');
   if(targetProject.plans.some(p=>p.id!==form.dataset.planId&&normalizedPlanName(p.name)===name)){form.elements.name.focus();throw Error('A Plan with this name already exists. Please change the Plan name.');}
   state.creatingPlan=true;
   try{
     let selectedId=form.dataset.planId;
     if(selectedId){
       const sku=values.sku_id||'',url='/api/plans/'+encodeURIComponent(selectedId);
       const payload={name,expected_sku_id:form.dataset.originalSku||null};
       if(sku!==form.dataset.originalSku){
         const target=form.elements.sku_id.selectedOptions[0].textContent;
         const count=targetProject.plans.find(p=>p.id===selectedId)?.tasks.length||0;
         const impact=count?`${count} linked Task${count===1?'':'s'} will follow this Plan. Existing results will be preserved.`:'All Test Cases and parameters will be preserved.';
         if(!window.confirm(`Change SKU from ${form.dataset.originalLabel} to ${target}? ${impact}`))return;
         payload.sku_id=sku;
       }
       await api(url+'/settings','PATCH',payload);
     }else{
       const created=await api('/api/create_plan','POST',{project:targetProject.name,plan_name:name,sku_id:form.dataset.skuId});
       selectedId=created.plan_id;state.caseId=null;state.definition=null;state.importSource=null;state.planSearch='';
     }
     selectPlanFor(targetProject,selectedId);
     state.dirty=false;state.panel=null;$('#plan-create-dialog').close();
     if(state.route[2]==='plan'&&selectedId!==state.route[3]){
       await refresh(false);location.hash=path(targetProject,{id:selectedId});
     }else await refresh();
     toast('Saved.');
   }finally{state.creatingPlan=false;}
 }else if(form.id==='name-form'){
   const name=values.name.trim();if(!name)throw Error('Enter a name.');const type=form.dataset.type;
   if(type==='new-project'){await api('/api/create_project','POST',{project:name});await refresh(false);state.dirty=false;state.panel=null;location.hash=path(state.projects.find(p=>p.name===name));}
   else if(type==='new-task'){const result=await api('/api/tasks','POST',{plan_id:plan.id,name});await refresh(false);state.dirty=false;state.panel=null;location.hash=path(project,plan,{id:result.id});}
   else if(type==='new-folder'){await api(`/api/plans/${plan.id}/folders`,'POST',{name});state.dirty=false;state.panel=null;await refresh();}
   else{await api(type==='rename-project'?'/api/rename_project':type==='rename-plan'?`/api/plans/${plan.id}`:`/api/tasks/${task.id}`,type==='rename-project'?'POST':'PATCH',type==='rename-project'?{old_name:project.name,new_name:name}:{name});state.panel=null;state.dirty=false;await refresh();}toast('Saved.');
 }else if(form.classList.contains('folder-form')){
   await api(`/api/folders/${form.dataset.id}`,'PATCH',{name:values.name,parent_id:values.parent_id||null});state.dirty=false;await refresh();toast('Folder saved.');
 }else if(form.id==='case-form'){
   const result=await api(`/api/plans/${plan.id}/testcases/${state.caseId}/definition`,'PUT',{source:state.definition.source,settings:currentSettings(),settings_revision:state.definition.settings_revision});state.definition=result;state.dirty=false;await refresh();toast('Plan Test Case saved. All Tasks use the updated definition.');
 }else if(form.id==='case-details'){
   await api(`/api/testcases/${state.caseId}`,'PATCH',{tc_name:values.name});if(values.folder_id!==undefined)await api(`/api/plans/${plan.id}/testcases/move`,'POST',{testcase_ids:[state.caseId],folder_id:values.folder_id||null});state.dirty=false;await refresh();toast('Test Case organization saved.');
 }else if(form.id==='scope-form'){
   await api(`/api/tasks/${task.id}/testcases/import`,'POST',{testcases:[...state.scope]});state.dirty=false;state.tab='execution';state.taskInfoEditor=null;await refresh();toast('Task scope saved.');
 }else if(form.id==='repository-create-folder-form'){
   if(state.repositoryCreatingFolder)return;
   const name=values.name.trim();if(!name)throw Error('Enter a name.');
   const parent=form.dataset.parentId;state.repositoryCreatingFolder=true;
   updateCreateFolderControls(form);
   try{
     const planId=form.dataset.planId;
     const created=await api(planId?`/api/plans/${planId}/folders`:'/api/repository/folders','POST',{name,parent_id:parent||null});
     selectCreatedFolder(created,planId?context().plan:null);
     state.dirty=false;$('#repository-create-folder-dialog').close();
     if(planId)await refresh();else await draw();
     revealCreatedRow(created.id,planId?'data-plan-folder':'data-folder-node');
     toast('Folder created.');
   }finally{state.repositoryCreatingFolder=false;}
 }else if(form.id==='repository-folder-form'){const selected=selectedRepositoryFolder(),id=form.dataset.id;const f=await api('/api/repository/folders'+(id?'/'+id:''),id?'PATCH':'POST',{name:values.name,parent_id:id?selected.parent_id:selected.id});state.repositoryFolder=f.id;state.panel=null;state.dirty=false;await draw();toast(id?'Folder updated.':'Repository folder created.');
 }else if(form.id==='repository-form'){
   const file=form.elements.file.files[0];if(!file||!file.name.toLowerCase().endsWith('.py'))throw Error('Choose a .py file.');
   const saved=await api('/api/repository/testcases','POST',{source:await file.text(),folder_id:values.folder_id||null});
   state.panel=null;state.dirty=false;await draw();toast(saved.already_exists?'Already exists':'Standard Test Case imported with a new source timestamp.');
 }else if(form.id==='settings-form'){
   values.verify_ssl=form.elements.verify_ssl.checked;await api(`/api/tasks/${task.id}/settings`,'PUT',values);state.dirty=false;state.taskInfoEditor=null;await refresh();toast('Task connection settings saved.');
 }else if(form.id==='annotation-form'){
   await api(`/api/tasks/${task.id}/testcases/${state.caseId}/status`,'PATCH',{status:values.status,reason:values.reason});await api('/api/task_tc/annotate','POST',{task_id:task.id,testcase_id:state.caseId,bug_id:values.bug_id});state.dirty=false;await refresh();toast('Manual result saved. Execution logs retained.');
 }else if(form.id==='input-form'){
   const prompt=form.executionPrompt;
   if(!prompt||!executionElementMatches(form)||(!prompt.id&&state.prompt!==prompt))return;
   await api('/api/input','POST',{session_id:prompt.session,prompt_id:prompt.id,value:values.value});
   if(prompt.id){task.prompt_id=null;executionPolledAt=0;form.remove();updateExecutionLog();checkAttention();}
   else if(state.prompt===prompt){state.prompt=null;form.remove();updateExecutionLog();}
   toast('Response submitted.');
 }
}
function inputForm(session,text){return `<form id="input-form" class="input-request" data-session="${escape(session)}"><label for="run-input" class="parameter-label">${escape(text)}</label><div class="actions"><input id="run-input" name="value" autocomplete="off" required><button class="primary">Submit response</button></div><p class="help">Execution waits here until you respond or stop it.</p></form>`;}
// Keep the display on a one-second clock. A heartbeat or summary refresh is not case activity.
let streamActivity = null;
function executionElapsed(task,c){
 const activity=task.activity;
 return c.status==='Running'&&activity?.case_id===c.id&&Number.isFinite(activity.elapsed_ms)?activity.elapsed_ms+(performance.now()-(activity.receivedAt??=performance.now())):c.duration_ms;
}
function executionTotal(task){
 const times=task.testcases.map(c=>executionElapsed(task,c)).filter(Number.isFinite);
 return times.length?times.reduce((sum,ms)=>sum+ms,0):null;
}
function updateRunningLabel(){
  if(offlineSince)return;
  for(const out of $$('[data-peer-total]')){
    const peer=executionView().peers.get(out.dataset.peerTotal);
    if(peer?.execution_active)out.textContent=formatExecutionTime(executionTotal(peer));
  }
 const total=$('[data-execution-total]'),current=context().task;
 if(total&&current){
   total.textContent=formatExecutionTime(executionTotal(current));
   for(const row of $$('[data-execution-case]')){
     if(row.dataset.executionCase!==current.activity?.case_id)continue;
     const c=current.testcases.find(c=>c.id===row.dataset.executionCase);
     if(c)row.querySelector('[data-execution-time]').textContent=formatExecutionTime(executionElapsed(current,c));
   }
 }
 const idleNotice = document.querySelector('.execution-case-table .execution-idle');
 if(!idleNotice)return;
 const caseId=idleNotice.closest('[data-execution-case]').dataset.executionCase;
 const task = context().task;
 const observed = task?.activity;
 const live = streamActivity && streamActivity.taskId===task?.id && streamActivity.caseId===caseId ? streamActivity : null;
 const snapshot = observed?.case_id===caseId && (!live || observed.session_id===live.session) ? observed.at_ms : 0;
 const last = Math.max(snapshot || 0, live?.at || 0);
 const idle = last ? Math.floor((Date.now()-last)/1000) : 0;
 const label = idle >= 3 ? 'IDLE: '+idle+'s' : '';
 if(idleNotice.textContent!==label)idleNotice.textContent=label;
}
setInterval(updateRunningLabel,1000);
function stream(session,taskId,caseId) {
 const activity = {taskId,session,caseId,log:newExecutionLog(),at:context().task?.activity?.session_id===session ? context().task.activity.at_ms : Date.now()};
 streamActivity = activity;
 if(context().task?.id===taskId)syncExecutionPreview(context().task);
 return new Promise((resolve,reject)=>{
 const source=new EventSource(`/api/stream/${session}`);let finished=false;
 source.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.type==='end'){finished=true;source.close();updateExecutionLog();resolve();return;}if(msg.type==='heartbeat')return;activity.at=msg.activity_at_ms || Date.now();if(msg.type==='input_resolved')state.prompt=null;
   appendLiveLog(activity.log,msg);
   if(msg.type==='input_required')state.prompt={session,text:msg.text};
   if(msg.type==='input_required'||msg.type==='input_resolved')updateExecutionLog();else scheduleExecutionLogUpdate();
   if(msg.type==='input_required'&&context().task?.id===taskId&&!executionDialog&&!planCaseDialog)syncExecutionPreview(context().task,caseId);
 };
 source.onerror=()=>{if(finished)return; source.close();reject(Error('Live connection interrupted. Use Resume monitoring to reconnect to the active Task.'));};
 }); }
async function runTask(id,ids,token,session=null){
 if(state.activeTask)throw Error('This window is already monitoring an execution.');state.activeTask=id;
 try{
   if(session)await stream(session,id,context().task?.testcases.find(c=>c.status==='Running')?.id);
   for(const tcId of ids){const current=await api(`/api/tasks/${id}/execution`);if(!current.execution_active||current.stop_requested)break;if(current.completed_testcase_ids?.includes(tcId))continue;const summary=await api(`/api/tasks/${id}/summary`);const tc=summary.testcases.find(c=>c.id===tcId);if(!tc||tc.status==='Passed'||tc.status==='Failed'||tc.status==='C-PASS')continue;
     const run=await api('/api/run','POST',{task_id:id,testcase_id:tcId,execution_token:token});streamActivity=null;await refresh();await stream(run.session_id,id,tcId);
   }
   const current=await api(`/api/tasks/${id}/execution`);if(current.execution_active&&!current.session_id)await api(`/api/tasks/${id}/execution/finish`,'POST',{execution_token:token});
   toast('Task execution finished. Current results are available.');
 }finally{streamActivity=null;state.activeTask=null;state.prompt=null;await refresh();updateExecutionLog();}
}
document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="#/tasks/info/"]');
 if(!link||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(!discard())return;
 state.dirty=false;
 (async()=>{
   if(state.panel){state.panel=null;await draw();}
   await TaskInfoDrawer.open(decodeURIComponent(link.getAttribute('href').split('/')[3]));
 })().catch(error=>toast(error.message,true));
},true);
document.addEventListener('click',event=>{const element=event.target.closest('[data-action]');if(!element||element.disabled)return;doAction(element.dataset.action,element).catch(e=>toast(e.message,true));});
document.addEventListener('submit',event=>{const form=event.target;if(form.closest('dialog')&&!['plan-create-form','repository-create-folder-form'].includes(form.id))return;event.preventDefault();const buttons=$$('button[type=submit],button:not([type]):not([data-action])',form);const dialogSubmit=form.closest('dialog')?event.submitter:null;dialogSubmit?.setAttribute('aria-busy','true');buttons.forEach(b=>b.disabled=true);submit(form).catch(e=>{if(form.id==='task-manager-form'){form.querySelector('#manager-form-error').textContent=e.message;}else if(form.id==='plan-create-form'){$('#plan-create-error').textContent=e.message;form.elements.name.focus();}else if(form.id==='repository-create-folder-form'){$('#repository-create-folder-error').textContent=e.message;form.elements.name.focus();}else toast(e.message,true);}).finally(()=>{dialogSubmit?.removeAttribute('aria-busy');if(form.id==='repository-create-folder-form')updateCreateFolderControls(form);else buttons.forEach(b=>b.disabled=false);});});
document.addEventListener('input',event=>{
 const el=event.target;
 if(el.dataset.infoSku){const fields=$$('[data-info-sku]',el.closest('tr'));fields.forEach((field,index)=>field.closest('td').classList.toggle('info-sku-different',index>0&&field.value!==fields[0].value));}
 if(el.id==='project-search'){openProjectPicker();let count=0;$$('[data-project-name]').forEach(button=>{button.hidden=!button.dataset.projectName.includes(el.value.trim().toLowerCase());if(!button.hidden)count++;});$('#project-search-empty').hidden=Boolean(count);return;}
 if(el.id==='manager-search'){state.managerSearch=el.value;$('#task-manager-content').innerHTML=TaskManagement.content(state.managedTasks,el.value,context().project?'my-task':state.managerTab||'schedule');TaskManagement.bindSchedule(api,draw,toast);return;}

 if(el.closest('#task-manager-form')&&['start_date','end_date'].includes(el.name)){const f=el.form;f.elements.start_date.required=false;f.elements.end_date.required=false;f.elements.end_date.min=f.elements.start_date.value;}
 if(el.id==='plan-search'){planListViewState().planSearch=el.value;$('#plan-case-list').innerHTML=planCaseTable(context().plan);syncCaseSelections();return;}
 if(el.id==='tree-search'){drawTree();return;}if(el.id==='case-search'||el.id==='folder-filter'){const search=($('#case-search')?.value||'').toLowerCase(),folder=$('#folder-filter')?.value;$$('#case-list [data-search]').forEach(row=>row.hidden=!KeywordSearch.matches(row.dataset.search,search)||(folder&&row.dataset.folder!==folder));return;}
 if(el.id==='repository-search'&&document.body.classList.contains('repository-page')){
   state.repoSearch=$('#repository-search').value;
   $('#repository-table').closest('.repository-list').innerHTML=repositoryTable();
   refreshRepoSelection();return;
 }
 if(el.id==='repository-search'&&state.panel==='add-repository'){
   state.repositoryAddSearch=el.value;
   state.repositoryAddSearchCollapse=new Set();
   $('#repository-table tbody').innerHTML=repositoryAddRows(context().plan,el.value.trim());
   syncCaseSelections();return;
 }
 if(el.closest('form')&&!el.closest('#input-form,#plan-import-form,#import-conflict-form,#task-cell-form,#task-meta-form')){state.dirty=true;if($('#save-state'))$('#save-state').textContent='Unsaved changes';}
 if(el.dataset.scope){el.checked?state.scope.add(el.dataset.scope):state.scope.delete(el.dataset.scope);$('#scope-count').textContent=state.scope.size+' selected';state.dirty=true;}
});
$('#plan-create-sku').addEventListener('change',event=>{
  $('#plan-create-error').textContent='';state.dirty=true;
});

function projectImportSelection(form){
 const pending=state.projectImport;
 if(!pending?.ready||!form.querySelector('#project-import-confirm')?.checked)return null;
 const classifications=[...form.querySelectorAll('[data-import-column]')].map(el=>({id:el.dataset.importColumn,kind:el.value}));
 if(classifications.some(c=>!['sku','project','skip'].includes(c.kind)))return null;
 if(classifications.length&&classifications.every(c=>c.kind==='skip'))return null;
 return {classifications,source_sha256:pending.preview.source_sha256,review_confirmed:true};
}
function updateProjectImportReview(form){
 const pending=state.projectImport;
 if(!pending?.ready)return;
 const separate=[...form.querySelectorAll('[data-import-column]')].filter(el=>el.value==='project').map(el=>pending.preview.columns.find(c=>c.id===el.dataset.importColumn).name);
 const hasMain=!pending.preview.columns.length||[...form.querySelectorAll('[data-import-column]')].some(el=>el.value==='sku');
 const names=[...(hasMain?[pending.preview.name]:[]),...separate];
 form.querySelector('#project-import-destinations').innerHTML=names.length?names.map(name=>`<li data-no-translate>${escape(name)}</li>`).join(''):'<li>No Projects selected.</li>';
 form.querySelector('[type=submit]').disabled=!projectImportSelection(form);
}
function renderProjectImportReview(form){
 const result=state.projectImport.preview,box=form.querySelector('#project-import-preview');
 box.innerHTML=`<p><span>Main Project</span>: <strong data-no-translate>${escape(result.name)}</strong></p><h3>Should any SKU become a Project?</h3><p class="help">Keep each SKU, promote it to a Project, or skip it without importing.</p>
 ${result.columns.length?`<div class="table-wrap import-classification"><table><thead><tr><th>Parsed SKU</th><th>Action</th></tr></thead><tbody>${result.columns.map(column=>`<tr><th scope="row" data-no-translate>${escape(column.name)}</th><td><select data-import-column="${escape(column.id)}" aria-label="${escape(column.name+' — promotion')}" required><option value="">Choose an answer</option><option value="sku">No, keep as SKU</option><option value="project">Yes, promote to Project</option><option value="skip">Skip (do not import)</option></select></td></tr>`).join('')}</tbody></table></div>`:'<p>No comparison columns. One Project will be created.</p>'}
 <p class="help">Skipped SKUs are not imported. Existing Projects remain unchanged.</p><h3>Projects to create</h3><ul id="project-import-destinations"></ul>
 <label class="checkbox-field"><input id="project-import-confirm" type="checkbox" required><span>I have confirmed each SKU action.</span></label>`;
 updateProjectImportReview(form);
}
async function importProjectDocument(file,name,preview,review=null){
 const data=new FormData();data.append('file',file);if(name)data.append('name',name);
 if(review){data.append('classifications',JSON.stringify(review.classifications));data.append('source_sha256',review.source_sha256);data.append('review_confirmed',String(review.review_confirmed));}
 const response=await fetch('/api/projects/import'+(preview?'/preview':''),{method:'POST',body:data});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Document import failed.');return result;
}
document.addEventListener('change',async event=>{
 if(event.target.id!=='project-document')return;
 const form=event.target.form,file=event.target.files[0],box=form.querySelector('#project-import-preview'),submit=form.querySelector('[type=submit]');
 const pending={file,ready:false};state.projectImport=pending;box.textContent='';submit.disabled=true;if(!file)return;
 box.textContent='Reading requirements document…';
 try{const result=await importProjectDocument(file,'',true);if(state.projectImport!==pending||!form.isConnected)return;
 pending.ready=true;pending.preview=result;renderProjectImportReview(form);
 }catch(error){if(state.projectImport===pending&&form.isConnected)box.textContent=error.message;}
});
document.addEventListener('change',event=>{
 if(!event.target.matches('[data-import-column],#project-import-confirm'))return;
 const form=event.target.closest('form');
 if(event.target.matches('[data-import-column]'))form.querySelector('#project-import-confirm').checked=false;
 updateProjectImportReview(form);
});
document.addEventListener('change',event=>{
 const input=event.target;if(!input.matches('[data-report-select]'))return;
 const choice=state.reportSelection;if(!choice||state.reportBusy)return;
 const plan=context().project?.plans.find(p=>p.id===input.dataset.planId);if(!plan)return;
 state.reportError='';
 if(input.dataset.reportSelect==='plan'){
   input.checked?choice.plans.add(plan.id):choice.plans.delete(plan.id);
   for(const task of plan.tasks)choice.tasks.delete(task.id);
 }else input.checked?choice.tasks.add(input.dataset.taskId):choice.tasks.delete(input.dataset.taskId);
 draw().catch(error=>toast(error.message,true));
});
const reportDialog=$('#report-compose-dialog');
reportDialog.addEventListener('close',()=>{state.reportDraft=null;state.reportDrag=null;state.reportError='';});
reportDialog.addEventListener('cancel',event=>{if(state.reportBusy)event.preventDefault();});
$('#report-compose-cancel').addEventListener('click',()=>reportDialog.close());
$('#report-compose-generate').addEventListener('click',()=>generateReportSelection());
reportDialog.addEventListener('click',event=>{
 const control=event.target.closest('[data-report-move]');if(!control||state.reportBusy)return;
 const row=control.closest('[data-report-item]'),area=row.dataset.area,key=row.dataset.reportItem;
 const index=state.reportDraft[area].findIndex(i=>i.kind+':'+i.id===key);
 if(control.dataset.reportMove==='area')moveReportItem(key,area==='report'?'reference':'report',state.reportDraft[area==='report'?'reference':'report'].length);
 else moveReportItem(key,area,index+(control.dataset.reportMove==='up'?-1:2));
});
function clearReportDrop(){for(const el of $$('#report-compose-dialog [data-drop]'))delete el.dataset.drop;}
reportDialog.addEventListener('dragstart',event=>{
 const row=event.target.closest('[data-report-item]');if(!row||state.reportBusy){event.preventDefault();return;}
 state.reportDrag=row.dataset.reportItem;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',state.reportDrag);row.classList.add('is-dragging');
});
reportDialog.addEventListener('dragover',event=>{
 const list=event.target.closest('[data-report-area]');if(!list||!state.reportDrag||state.reportBusy)return;
 event.preventDefault();event.dataTransfer.dropEffect='move';clearReportDrop();
 const row=event.target.closest('[data-report-item]');
 if(row){const rect=row.getBoundingClientRect();row.dataset.drop=event.clientY<rect.top+rect.height/2?'before':'after';}
 else list.dataset.drop='inside';
 const bounds=list.getBoundingClientRect();if(event.clientY<bounds.top+28)list.scrollTop-=12;else if(event.clientY>bounds.bottom-28)list.scrollTop+=12;
});
reportDialog.addEventListener('drop',event=>{
 const list=event.target.closest('[data-report-area]');if(!list||!state.reportDrag||state.reportBusy)return;
 event.preventDefault();const area=list.dataset.reportArea,row=event.target.closest('[data-report-item]');
 let index=state.reportDraft[area].length;
 if(row){index=state.reportDraft[area].findIndex(i=>i.kind+':'+i.id===row.dataset.reportItem);const rect=row.getBoundingClientRect();if(event.clientY>=rect.top+rect.height/2)index++;}
 const key=state.reportDrag;state.reportDrag=null;clearReportDrop();moveReportItem(key,area,index);
});
reportDialog.addEventListener('dragend',()=>{state.reportDrag=null;clearReportDrop();for(const row of $$('.report-compose-item.is-dragging'))row.classList.remove('is-dragging');});
document.addEventListener('change',event=>{const el=event.target;
 if(el.hasAttribute('data-list-select-all')){const type=el.dataset.listSelectAll;for(const item of listSelectionItems(type))setItemSelection(type,item,el.checked);syncCaseSelections();return;}
 if(el.id==='execution-task-select'){
   switchExecutionTask(el.value).catch(e=>toast(e.message,true));
   return;
 }
 if(el.id==='execution-filter'){const task=context().task;if(!task)return;executionView().filters[task.id]=el.value;syncExecutionControls();return;}
if(el.id==='project-switcher'){const p=state.projects.find(p=>p.id===el.value);if(p){const section=!state.route[2]?'info':['info','reports','bugs'].includes(state.route[2])?state.route[2]:'plans';location.hash=path(p)+'/'+section;el.value=context().project.id;}return;}if(el.classList.contains('repository-batch-check')){changeItemSelection('repository',{kind:el.dataset.kind,id:el.dataset.id},el.checked);syncCaseSelections();return;}if(el.id==='repository-folder-filter'){state.repositoryFolder=el.value;draw().catch(e=>toast(e.message,true));return;}if(el.classList.contains('repository-move')){api(`/api/repository/testcases/${el.dataset.id}/folder`,'PUT',{folder_id:el.value||null}).then(()=>draw()).catch(e=>toast(e.message,true));return;}if(el.id==='folder-filter')el.dispatchEvent(new Event('input',{bubbles:true}));});
document.addEventListener('click',event=>{if(event.target.classList.contains('repository-rename')||event.target.classList.contains('repository-batch-check'))event.stopPropagation();},true);
document.addEventListener('keydown',event=>{
 const tab=event.target.closest('[data-task-info-tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();const tabs=$$('[data-task-info-tab]'),index=tabs.indexOf(tab);
 const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
 tabs[next].focus();tabs[next].click();
});
document.addEventListener('keydown',async event=>{
 const input=event.target;if(!input.classList.contains('repository-rename')||input.classList.contains('plan-folder-rename'))return;
 if(event.key==='Escape'){event.preventDefault();state.repositoryRename=null;await draw();return;}
 if(event.key!=='Enter')return;event.preventDefault();input.disabled=true;
 try{await api(`/api/repository/folders/${input.dataset.id}`,'PATCH',{name:input.value});state.repositoryRename=null;await draw();toast('Folder renamed.');}
 catch(error){input.disabled=false;input.focus();toast(error.message,true);}
});

function resizeCasePreview(handle,width){
 const value=Math.max(25,Math.min(70,width));
 previewWidths.set(handle.getAttribute('aria-controls'),value);
 handle.closest('.repository-layout').style.setProperty('--preview-ratio',value/100);
 handle.setAttribute('aria-valuenow',Math.round(value));
}
document.addEventListener('pointerdown',event=>{
 const handle=event.target.closest('.repository-resizer');
 if(!handle||event.button!==0||!event.isPrimary)return;
 const bounds=handle.closest('.repository-layout').getBoundingClientRect();
 const divider=handle.getBoundingClientRect(),available=bounds.width-divider.width;
 if(available<=0)return;
 event.preventDefault();handle.focus({preventScroll:true});handle.setPointerCapture(event.pointerId);
 // Preserve the pointer's offset within the grip to avoid jumping on first movement.
 const offset=divider.right-event.clientX;
 const move=e=>{
   if(e.pointerId===event.pointerId)resizeCasePreview(handle,(bounds.right-e.clientX-offset)/available*100);
 };
 const finish=()=>{
   handle.removeEventListener('pointermove',move);
   document.body.classList.remove('resizing-repository');
 };
 handle.addEventListener('pointermove',move);
 handle.addEventListener('lostpointercapture',finish,{once:true});
 document.body.classList.add('resizing-repository');
});
document.addEventListener('keydown',event=>{
 const handle=event.target.closest('.repository-resizer');if(!handle)return;
 const width=previewWidths.get(handle.getAttribute('aria-controls'))??defaultPreviewWidth;
 const next={ArrowLeft:width+2,ArrowRight:width-2,Home:25,End:70}[event.key];
 if(next===undefined)return;event.preventDefault();resizeCasePreview(handle,next);
});

async function resolveImportConflicts(conflicts){
 const dialog=$('#import-conflict-dialog'),form=$('#import-conflict-form');
 let index=0;const decisions={};
 const render=()=>{
  const c=conflicts[index];
  const destination=t=>c.target_scope+' · '+t.path;
  const options=c.targets.map(t=>`<option value="${escape(t.id)}" data-no-translate>${escape(TaipeiTime.format(latestSourceDate(t)||t.modified_at))} · ${escape(t.path)}</option>`).join('');
  $('#import-conflict-items').innerHTML=`<div class="conflict-case-name"><span>Test Case Name</span><strong data-no-translate>${escape(c.name)}</strong></div>
    <dl class="conflict-paths"><dt>Import source</dt><dd data-no-translate>${escape(c.source_scope)} · ${escape(c.source_path)}</dd>
    <dt>Overwrite target</dt><dd data-conflict-destination data-no-translate>${escape(destination(c.targets[0]))}</dd></dl>
    ${c.targets.length>1?`<label class="field"><span>Latest source date</span><select id="conflict-target">${options}</select></label>`:''}
    ${conflicts.length>1?`<p class="help">${index+1} / ${conflicts.length}</p>`:''}
    <div class="conflict-actions dialog-commands">${c.same_version?'':'<button type="button" class="plan-create" data-conflict-choice="coexist">Keep</button>'}<button type="button" class="danger" data-conflict-choice="overwrite">Overwrite</button><button type="button" data-conflict-choice="skip">Skip</button><button type="button" data-action="cancel-import-conflicts">Cancel</button></div>`;
  const selector=form.querySelector('#conflict-target');
  if(selector)selector.onchange=()=>{form.querySelector('[data-conflict-destination]').textContent=destination(c.targets[selector.selectedIndex]);};
 };
 render();dialog.showModal();form.querySelector('[data-action=cancel-import-conflicts]')?.focus();
 return new Promise(resolve=>{
  const finish=value=>{form.removeEventListener('click',choose);dialog.removeEventListener('close',cancel);dialog.close();resolve(value);};
  const cancel=()=>finish(null);
  const choose=event=>{
   const button=event.target.closest('[data-conflict-choice]');if(!button)return;event.preventDefault();event.stopPropagation();
   const c=conflicts[index],target=c.targets.find(t=>t.id===$('#conflict-target')?.value)||c.targets[0];
   decisions[c.id]={action:button.dataset.conflictChoice,target_id:target.id,target_token:target.token};
   if(++index===conflicts.length)finish(decisions);else{render();form.querySelector('[data-action=cancel-import-conflicts]')?.focus();}
  };
  form.addEventListener('click',choose);dialog.addEventListener('close',cancel);
 });
}
async function submitPickedCases(plan){
 const source=state.importSource,selection=state.importSelection;
 if(!source||!selection.size||state.importBusy||state.importLoading||state.importCommitted||plan.locked)return;
 const folder_ids=[],case_ids=[];
 for(const key of selection){
   if(key.startsWith('folder:'))folder_ids.push(key.slice(7));else case_ids.push(key.slice(5));
 }
 const target=state.importTargetId,request={kind:'picked',source_type:source.type,source_plan_id:source.planId,target_folder_id:target,folder_ids,case_ids,decisions:{}};
 $('#toast-popup')?.remove();
 state.importBusy=true;refreshImportSelection();
 try{
   while(context().plan?.id===plan.id&&state.importSource===source){
     try{await api('/api/plans/'+plan.id+'/import-cases','POST',request);}
     catch(error){
       if(error.status!==409||!error.details?.conflicts)throw error;
       const decisions=await resolveImportConflicts(error.details.conflicts);
       if(!decisions)return;
       Object.assign(request.decisions,decisions);continue;
     }
     if(context().plan?.id!==plan.id||state.importSource!==source)return;
     state.importCommitted=true;
     state.planSearch='';state.planSearchCollapse=null;
     let id=target;
     while(id){state.planCollapsed.delete(id);id=plan.folders.find(f=>f.id===id)?.parent_id;}
     state.planCollapsed.delete('');saveFolderExpansions();
     await closeImportWorkspace(true);toast('Imported.');return;
   }
 }finally{state.importBusy=false;if(state.importSource===source)refreshImportSelection();}
}
async function closeImportWorkspace(imported=false){
 const planId=context().plan?.id;
 const scrollTop=state.importReturnScrollTop;
 if(imported){
   const source=state.importSource;
   state.importBusy=true;
   try{await refresh(false);}catch(error){throw Error('Import completed, but the Plan could not be refreshed. '+error.message);}finally{state.importBusy=false;}
   if(state.importSource!==source)return;
 }
 state.importSource=null;
 const committed=state.importCommitted;
 state.importCommitted=false;
 const dialog=$('#plan-import-workspace-dialog');
 dialog?.close();dialog?.remove();
 if(imported||committed)await draw();
 if(context().plan?.id!==planId||state.importSource)return;
 ($('#plan-command-bar [data-action="choose-import-source"]:enabled')||$('#plan-command-bar button:enabled'))?.focus({preventScroll:true});
 const list=$('#plan-case-list>.repository-scroll');
 // The main list gets its final height in the next animation frame.
 if(list)requestAnimationFrame(()=>{if(imported)planRows().find(row=>row.dataset.planFolder===state.importTargetId)?.scrollIntoView({block:'start'});else list.scrollTop=scrollTop||0;});
}
async function loadImportSource(value){
 const targetPlan=context().plan?.id,previousSource=state.importSource,dialog=$('#plan-import-workspace-dialog');let source;
 if(value==='repository'){
   const [cases,folders,historyDirectory]=await Promise.all([
     api('/api/repository/testcases'),api('/api/repository/folders'),loadRepositoryHistoryDirectory()
   ]);
   source={type:'repository',label:'Repository',folders,historyDirectory,cases:cases.map(c=>({...c,automation:c.metadata.automation}))};
 }else{
   await refresh(false);const id=value.slice(5),project=state.projects.find(p=>p.plans.some(x=>x.id===id)),plan=project?.plans.find(p=>p.id===id);
   if(!plan)throw Error('Source Plan not found');
   source={type:'plan',planId:id,label:plan.name,folders:plan.folders,tree_order:plan.tree_order,cases:plan.testcases.filter(c=>c.script_kind==='single').map(c=>({...c,name:c.tc_name}))};
 }
 if(context().plan?.id!==targetPlan||dialog&&!dialog.isConnected||previousSource&&(state.importBusy||state.importSource!==previousSource))return;
 if(!previousSource){
   state.importReturnScrollTop=$('#plan-case-list>.repository-scroll')?.scrollTop??0;
 }
 source.pickChildren=importPickChildren(source);
 state.planImportResult=null;
 state.importSource=source;state.importSelection=new Set();state.importAnchor=null;state.importCollapsed=new Set();state.importSearch='';state.importCommitted=false;$('#plan-import-dialog').close();renderImportWorkspace();
 if(previousSource&&state.importSource===source)$('#import-workspace-source')?.focus({preventScroll:true});
}
$('#plan-import-form').addEventListener('submit',async event=>{
 event.preventDefault();event.stopPropagation();const submit=event.target.querySelector('[type=submit]');submit.disabled=true;submit.setAttribute('aria-busy','true');
 try{await loadImportSource($('#plan-import-source').value);}catch(error){$('#plan-import-error').textContent=error.message;}finally{submit.removeAttribute('aria-busy');submit.disabled=false;}
});
document.addEventListener('change',async event=>{
 const selector=event.target;if(selector.id!=='import-workspace-source')return;
 if(state.importBusy){selector.value=state.importSource.type==='repository'?'repository':'plan:'+state.importSource.planId;return;}
 selector.disabled=true;state.importLoading=true;refreshImportSelection();
 try{await loadImportSource(selector.value);}catch(error){
   if(state.importSource){
     selector.value=state.importSource.type==='repository'?'repository':'plan:'+state.importSource.planId;
     toast(error.message,true);
   }
 }finally{selector.disabled=false;state.importLoading=false;refreshImportSelection();}
});
document.addEventListener('input',event=>{if(event.target.id==='import-source-search'){state.importSearch=event.target.value;$('#import-source-list').innerHTML=importSourceTable();syncCaseSelections();}});
let planDrag=null,repositoryDrag=null;
const planTargets='[data-plan-folder],[data-plan-case]';
const repositoryTargets='[data-folder-node],[data-repository-id]';
function clearDrop(selector,finished=false){
 $$(selector).forEach(n=>{n.removeAttribute('data-drop');if(finished)n.removeAttribute('data-drop-allowed');});
}
function clearPlanDrop(finished=false){clearDrop(planTargets,finished);}
function clearRepositoryDrop(finished=false){clearDrop(repositoryTargets,finished);}
function descendant(folders,id,ancestor){
 const seen=new Set();
 while(id&&!seen.has(id)){if(id===ancestor)return true;seen.add(id);id=folders.find(f=>f.id===id)?.parent_id;}
 return false;
}
function dropMode(event,node,caseTarget,insideOnly){
 const rect=node.getBoundingClientRect(),fraction=(event.clientY-rect.top)/rect.height;
 return caseTarget?(fraction<.5?'before':'after'):insideOnly?'inside':fraction<.25?'before':fraction>.75?'after':'inside';
}
function planDestination(node,event){
 const {plan}=context(),drag=planDrag;if(!node||!plan||plan.locked||!drag||drag.planId!==plan.id)return null;
 const caseId=node.dataset.planCase,caseTarget=caseId!==undefined;
 if(caseTarget&&(drag.kind==='batch'&&drag.case_ids.includes(caseId)||drag.kind==='case'&&drag.id===caseId))return null;
 const tc=caseTarget?plan.testcases.find(c=>c.id===caseId):null;
 const folderId=caseTarget?tc?.folder_id||null:node.dataset.planFolder||null;
 const mode=event?dropMode(event,node,caseTarget,!folderId):'inside';
 const parent=mode==='inside'||caseTarget?folderId:plan.folders.find(f=>f.id===folderId)?.parent_id;
 if(drag.kind==='batch'&&drag.folder_ids.some(id=>id===folderId||descendant(plan.folders,parent,id)))return null;
 if(drag.kind==='folder'&&(drag.id===folderId||descendant(plan.folders,parent,drag.id)))return null;
 return {node,mode,folderId:parent,caseId};
}
function repositoryDestination(node,event){
 const drag=repositoryDrag;if(!node||!drag)return null;
 const caseId=node.dataset.repositoryId,caseTarget=caseId!==undefined;
 const ids=drag.kind==='case'?[drag.id]:drag.case_ids||[],folders=drag.kind==='folder'?[drag.id]:drag.folder_ids||[];
 if(caseTarget&&ids.includes(caseId))return null;
 const tc=caseTarget?state.repository.find(c=>c.id===caseId):null;
 const folder=state.repositoryFolders.find(f=>f.id===(caseTarget?tc?.folder_id:node.dataset.folderNode));if(!folder)return null;
 const mode=event?dropMode(event,node,caseTarget,folder.is_root):'inside';
 const parent=mode==='inside'||caseTarget?folder.id:folder.parent_id;
 if(folders.some(id=>id===folder.id||descendant(state.repositoryFolders,parent,id)))return null;
 return {node,mode,folder,parent,caseId};
}
function treeDropInsertion(drag,dest,plan){
 const {node,mode,caseId}=dest;
 const folders=drag.folder_ids||(drag.kind==='folder'?[drag.id]:[]);
 const cases=drag.case_ids||(drag.kind==='case'?[drag.id]:[]);
 const payload={folder_ids:folders,case_ids:cases,relative_to:caseId??(plan?node.dataset.planFolder:node.dataset.folderNode),
   anchor_kind:caseId?'case':'folder',insertion:mode};
 if(drag.kind==='batch'){
  const selected=new Set([...folders.map(id=>'folder:'+id),...cases]);
  const visible=(plan?planRows():repoRows()).map(row=>plan?(row.dataset.planCase??'folder:'+row.dataset.planFolder):(row.dataset.repositoryId??'folder:'+row.dataset.folderNode));
  payload.item_order=[...new Set([...visible.filter(key=>selected.has(key)),...selected])];
 }
 return payload;
}
function markDestinations(selector,resolve){$$(selector).forEach(node=>{if(resolve(node))node.dataset.dropAllowed='true';});}
document.addEventListener('change',async event=>{
 const selector=event.target;if(selector.id!=='plan-picker')return;
 const {project,plan}=context();
 if(!discard()){selector.value=plan?.id||state.activePlanTabs[project.id];return;}
 const choice=planChoices(project).find(c=>c.key===selector.value);
 if(!choice)return;
 selectPlanFor(project,choice.key);
 state.planStepFocus=null;
 state.caseId=null;state.definition=null;state.planSearch='';state.planCollapsed=new Set();state.planFolder=null;
 state.importSource=null;state.panel=null;state.dirty=false;state.tab='cases';
 if(state.route[2]==='plan'){location.hash=choice.plan?path(project,choice.plan):path(project)+'/plans';return;}
 try{await draw();$('#plan-picker')?.focus();}catch(error){toast(error.message,true);}
});
document.addEventListener('dragstart',event=>{
 const inPlan=document.body.classList.contains('plan-workspace');
 if(inPlan){
  if(context().plan?.locked||state.importBusy)return;
  {
   const row=event.target.closest('[data-plan-case][draggable="true"]'),folder=event.target.closest('[data-plan-folder][draggable="true"]');
   if(!row&&!folder)return;if(!discard()){event.preventDefault();return;}state.dirty=false;
   const kind=row?'case':'folder',id=row?.dataset.planCase||folder.dataset.planFolder,selection=planSelectionData();
   if((row||folder).getAttribute('aria-selected')==='true'){
     if(planSelection().has('folder:')){event.preventDefault();return;}
     if(selection.folder_ids.length===1&&!selection.case_ids.length)planDrag={kind:'folder',id:selection.folder_ids[0],planId:context().plan.id};
     else if(!selection.folder_ids.length&&selection.case_ids.length===1)planDrag={kind:'case',id,planId:context().plan.id};
     else planDrag={kind:'batch',id,...selection,planId:context().plan.id};
   }else planDrag={kind,id,planId:context().plan.id};
  }
   event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain',JSON.stringify({kind:planDrag.kind,id:planDrag.id}));
  markDestinations(planTargets,planDestination);
 }else if(document.body.classList.contains('repository-page')){
  const row=event.target.closest('[data-repository-id][draggable="true"]'),folder=event.target.closest('[data-folder-node][draggable="true"]');
  if(!row&&!folder)return;
  const kind=row?'case':'folder',id=row?.dataset.repositoryId||folder.dataset.folderNode;
  const selected=state.repositorySelection;
  const selectedRow=(row||folder).getAttribute('aria-selected')==='true';
  if(selectedRow&&selected.has('folder:'+state.repositoryFolders.find(f=>f.is_root)?.id)){event.preventDefault();return;}
  repositoryDrag=selectedRow||folder?.querySelector('.repository-batch-check')?.indeterminate?{kind:'batch',...repositorySelectionData()}:{kind,id};
  if(selectedRow&&repositoryDrag.folder_ids.length===1&&!repositoryDrag.case_ids.length)repositoryDrag={kind:'folder',id:repositoryDrag.folder_ids[0]};
  // Batch case order follows the displayed order, not checkbox click order.
  if(repositoryDrag.case_ids)repositoryDrag.case_ids=state.repository.filter(c=>repositoryDrag.case_ids.includes(c.id)).map(c=>c.id);
  event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',JSON.stringify(repositoryDrag));
  markDestinations(repositoryTargets,repositoryDestination);
 }
});
function updateDropTarget(event){
 if(planDrag){
  clearPlanDrop();const dest=event.target.closest('.import-source-pane')?null:planDestination(event.target.closest(planTargets),event);
  if(!dest){event.dataTransfer.dropEffect='none';return;}
  event.preventDefault();event.dataTransfer.dropEffect=planDrag.kind==='import'?'copy':'move';
  const sameFolder=planDrag.mergeName&&context().plan.folders.some(f=>f.id===dest.node.dataset.planFolder&&f.name.toLowerCase()===planDrag.mergeName);
  dest.node.dataset.drop=sameFolder?'inside':dest.mode;
 }else if(repositoryDrag){
  clearRepositoryDrop();const dest=repositoryDestination(event.target.closest(repositoryTargets),event);
  if(!dest){event.dataTransfer.dropEffect='none';return;}
  event.preventDefault();event.dataTransfer.dropEffect='move';dest.node.dataset.drop=dest.mode;
 }
}
document.addEventListener('dragenter',updateDropTarget);
document.addEventListener('dragover',updateDropTarget);
document.addEventListener('dragleave',event=>{
 const node=event.target.closest('[data-drop]');if(node&&!node.contains(event.relatedTarget))node.removeAttribute('data-drop');
});
function planListViewState(){
 return state;
}
function expandPlanDropTarget(mode,folderId){
 if(mode!=='inside')return;
 const id=folderId??'';
 const filter=planListViewState();
 if(filter.planSearch?.trim())filter.planSearchCollapse.ids.delete(id);
 else if(filter.planCollapsed?.delete(id)&&!state.importSource)saveFolderExpansions();
}
document.addEventListener('drop',async event=>{
 if(planDrag){
  event.preventDefault();const dest=event.target.closest('.import-source-pane')?null:planDestination(event.target.closest(planTargets),event),drag=planDrag;
  planDrag=null;clearPlanDrop(true);if(!dest)return;
  const {plan}=context(),{folderId,caseId,mode}=dest;
  try{
   if(mode!=='inside'){
    await api(`/api/plans/${plan.id}/items/move`,'POST',{folder_id:folderId,...treeDropInsertion(drag,dest,true)});
    if(drag.kind==='batch')planSelection().clear();
   }else if(drag.kind==='batch'){await api(`/api/plans/${plan.id}/items/move`,'POST',{folder_ids:drag.folder_ids,case_ids:drag.case_ids,folder_id:folderId});planSelection().clear();}
   else if(drag.kind==='case')await api(`/api/plans/${plan.id}/testcases/move`,'POST',{testcase_ids:[drag.id],folder_id:folderId});
   else await api(`/api/folders/${drag.id}`,'PATCH',{parent_id:folderId});
   expandPlanDropTarget(mode,folderId);
   await refresh();toast(drag.kind==='case'?'Test Case moved.':'Folder moved.');
  }catch(error){toast(error.message,true);}
 }else if(repositoryDrag){
  event.preventDefault();const dest=repositoryDestination(event.target.closest(repositoryTargets),event),drag=repositoryDrag;
  repositoryDrag=null;clearRepositoryDrop(true);if(!dest)return;
  const {folder,parent,mode}=dest;
  try{
   if(mode!=='inside'){
    await api('/api/repository/batch','POST',{action:'move',folder_id:parent,...treeDropInsertion(drag,dest,false)});
    if(drag.kind==='batch')state.repositorySelection.clear();
   }else if(drag.kind==='batch'){await api('/api/repository/batch','POST',{...drag,action:'move',folder_id:folder.id});state.repositorySelection.clear();}
   else if(drag.kind==='case')await api(`/api/repository/testcases/${drag.id}/folder`,'PUT',{folder_id:folder.id});
   else await api(`/api/repository/folders/${drag.id}`,'PATCH',{parent_id:folder.id});
   if(mode==='inside'){
    if(state.repoSearch?.trim())state.repoSearchCollapse.ids.delete(folder.id);
    else if(state.repositoryCollapsed?.delete(folder.id))saveFolderExpansions();
   }
   await draw();toast(drag.kind==='case'?'Test Case moved.':'Folder moved.');
  }catch(error){toast(error.message,true);}
 }
});
document.addEventListener('dragend',()=>{planDrag=null;repositoryDrag=null;clearPlanDrop(true);clearRepositoryDrop(true);});

$('#repository-create-folder-name').addEventListener('input',event=>updateCreateFolderControls(event.target.form));
$('#repository-create-folder-dialog').addEventListener('cancel',event=>{if(state.repositoryCreatingFolder)event.preventDefault();else state.dirty=false;});
$('#repository-file-picker').addEventListener('change',async event=>{
  const picker=event.target,files=[...picker.files],folder=picker.dataset.folderId;
  if(!files.length||state.repositoryImporting)return;
  state.repositoryImporting=true;
  const results=files.map(file=>({file,status:'Pending',detail:''}));
  const dialog=document.createElement('dialog');dialog.id='repository-import-results';dialog.setAttribute('aria-labelledby','repository-import-results-title');
  dialog.innerHTML='<h2 id="repository-import-results-title">Import Test Cases</h2><p data-import-progress role="status" aria-live="polite"></p><div class="table-wrap"><table><thead><tr><th>File</th><th>Result</th><th>Details</th></tr></thead><tbody></tbody></table></div><div class="actions dialog-commands"><button type="button" data-import-close disabled>Close</button></div>';
  const close=()=>{if(state.repositoryImporting)return;dialog.close();dialog.remove();};
  dialog.querySelector('[data-import-close]').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  const render=()=>{
    const imported=results.filter(r=>r.status==='Imported').length,failed=results.filter(r=>r.status==='Failed').length;
    const skipped=results.filter(r=>r.status==='Already exists').length;
    dialog.querySelector('[data-import-progress]').textContent=(state.repositoryImporting?'Importing… ':'Complete. ')+imported+' imported, '+(skipped?skipped+' skipped, ':'')+failed+' failed, '+files.length+' total.';
    dialog.querySelector('tbody').innerHTML=results.map(r=>'<tr><td data-no-translate>'+escape(r.file.name)+'</td><td>'+escape(r.status)+'</td><td data-no-translate>'+escape(r.detail)+'</td></tr>').join('');
  };
  document.body.append(dialog);render();dialog.showModal();
  try{
    for(const result of results){
      result.status='Importing';render();
      try{
        if(!result.file.name.toLowerCase().endsWith('.py'))throw Error('Choose a .py file.');
        const saved=await api('/api/repository/testcases','POST',{source:await result.file.text(),folder_id:folder||null});
        result.status=saved.already_exists?'Already exists':'Imported';result.detail=saved.name||saved.tc_name||'';
      }catch(error){result.status='Failed';result.detail=error.message;}
      render();
    }
    if(results.some(r=>r.status==='Imported')){
      state.repositoryCollapsed?.delete(folder);saveFolderExpansions();state.repositoryFolder=folder;if(state.route[0]==='repository')await draw();
    }
  }catch(error){toast('Files processed, but the list could not refresh: '+error.message,true);}
  finally{state.repositoryImporting=false;picker.value='';render();dialog.querySelector('[data-import-close]').disabled=false;}
});
$('#plan-create-dialog').addEventListener('cancel',event=>{if(state.creatingPlan)event.preventDefault();else state.dirty=false;});
window.addEventListener('hashchange',()=>navigate().catch(e=>toast(e.message,true)));
window.addEventListener('beforeunload',event=>{if(state.dirty||state.repositoryImporting){event.preventDefault();event.returnValue='';}});
async function selectFloatingCase(row){
 if(!CaseWindows.isOpen())return;
 if(state.dirty&&!discard())return;state.dirty=false;
 const {plan}=context();const ref=row.hasAttribute('data-plan-case')?planCaseReference(plan,row.dataset.planCase):repositoryCaseReference(row.dataset.repositoryId);
 if(state.importSource){state.importSource=null;await draw();}
 await CaseWindows.select(ref);
}
document.addEventListener('click',event=>{
 if(event.target.closest('button,input,select,a,label'))return;
 const row=event.target.closest('#repository-table [data-plan-case],#repository-table [data-repository-id]');if(row&&!row.closest('[inert]'))selectFloatingCase(row).catch(e=>toast(e.message,true));
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Enter'||!event.target.matches('#repository-table [data-plan-case],#repository-table [data-repository-id]'))return;
 event.preventDefault();selectFloatingCase(event.target).catch(e=>toast(e.message,true));
});
CaseWindows.configure({api,renderFields:parameterFields,onSaved:async()=>{await refresh();toast('Parameters saved.');},onError:error=>toast(error.message,true),onSelected:ref=>{
 for(const row of document.querySelectorAll('[data-plan-case],[data-repository-id]')){const selected=ref.kind==='plan'?row.dataset.planCase===ref.caseId&&context().plan?.id===ref.planId:row.dataset.repositoryId===ref.caseId;row.toggleAttribute('data-window-selected',selected);}
}});
sizeGlobalNavigation();
refresh(false).then(navigate).catch(e=>{$('#workspace').setAttribute('aria-busy','false');$('#workspace').innerHTML=empty('Unable to load BMC Agent',e.message,button('Retry','retry','primary'));toast(e.message,true);});
document.addEventListener('click',event=>{if(event.target.closest('[data-action=retry]'))refresh(false).then(navigate).catch(e=>toast(e.message,true));});
})();

/* Match Task List's viewport bottom spacing for the normal Plan list. */
let planListSizeFrame=0;
function schedulePlanListSize(){
 if(planListSizeFrame)return;
 planListSizeFrame=requestAnimationFrame(()=>{
  planListSizeFrame=0;
  const layout=document.querySelector('body.plan-workspace #workspace .repository-layout');
  if(!layout||layout.closest('[inert],dialog'))return;
  const height=Math.max(0,window.innerHeight-layout.getBoundingClientRect().top-10)+'px';
  if(layout.style.getPropertyValue('--plan-list-height')!==height)layout.style.setProperty('--plan-list-height',height);
 });
}
new MutationObserver(schedulePlanListSize).observe(document.getElementById('workspace'),{childList:true,subtree:true});
new ResizeObserver(schedulePlanListSize).observe(document.getElementById('workspace'));
window.addEventListener('resize',schedulePlanListSize);
schedulePlanListSize();

// Scroll events do not bubble. Capture them for nested panes and the viewport.
const scrollbarIdleTimers=new WeakMap();
document.addEventListener('scroll',event=>{
 const pane=event.target===document?document.scrollingElement:event.target;
 if(!(pane instanceof Element))return;
 if(!pane.hasAttribute('data-scroll-active'))pane.setAttribute('data-scroll-active','');
 clearTimeout(scrollbarIdleTimers.get(pane));
 scrollbarIdleTimers.set(pane,setTimeout(()=>{
   pane.removeAttribute('data-scroll-active');
   scrollbarIdleTimers.delete(pane);
 },800));
},{capture:true,passive:true});
