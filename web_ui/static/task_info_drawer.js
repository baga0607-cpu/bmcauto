'use strict';
window.TaskInfoDrawer = (() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pages = [['overview','Overview'],['scope','Scope'],['connection','Connection'],['dut','DUT Config'],['note','Note']];
  let host, services, task, page = 'overview', baseline = '', settings, summary, saving = false, loading = false, opening = false, origin;
  const query = selector => host?.querySelector(selector);
  const form = () => query('form');
  const snapshot = () => form() ? JSON.stringify({fields:[...new FormData(form()).entries()],firmware:[...form().querySelectorAll('[data-fw-component],[data-fw-version]')].map(input => input.value)}) : '';
  const dirty = () => Boolean(host && baseline !== snapshot());
  const locked = () => page === 'connection' ? task.execution_active && task.execution_phase!=='Interrupted' : task.locked;
  let collapsedFolders = new Set();

  function scopeTree(plan, included) {
    const rowAttrs = ancestors => `data-scope-ancestors="${escape(JSON.stringify(ancestors))}" style="--depth:${ancestors.length}"`;
    const folderRow = (id, name, ancestors, children, count) => {
      const toggle = children
        ? `<button type="button" class="folder-collapse" data-scope-toggle="${escape(id)}" aria-label="Toggle ${escape(name)}" aria-expanded="true">${services.folderTriangle()}</button>`
        : '<span class="folder-collapse-spacer"></span>';
      return `<tr class="repository-folder-row" ${rowAttrs(ancestors)}><td><div class="scope-pick-line"><input type="checkbox" data-scope-folder="${escape(id)}" aria-label="Include folder ${escape(name)}"><span class="scope-pick-indent"></span>${toggle}<span class="repository-folder-name">${services.planFolderLabel(name,count)}</span></div></td></tr>${children}`;
    };
    const children = (parent, ancestors) => services.planTreeChildren(plan,parent,
      f => folderRow(f.id,f.name,ancestors,children(f.id,[...ancestors,f.id])),
      c => `<tr ${rowAttrs(ancestors)}><td><div class="scope-pick-line"><input type="checkbox" name="case" value="${escape(c.id)}" aria-label="Include ${escape(c.tc_name)}" ${included.has(c.id) ? 'checked' : ''} ${c.script_kind !== 'single' ? 'data-retired disabled' : ''}><span class="scope-pick-indent"></span><span class="folder-collapse-spacer"></span><span class="execution-case-name">${services.planCaseLabel(c)}</span></div></td></tr>`);
    const rows = children(null,['']);
    return `<div class="scope-tree-scroll"><table class="scope-picker scope-list case-list-tree scope-tree repository-hierarchy" aria-label="Plan folders and Test Cases"><tbody>${folderRow('',plan.name,[],rows,plan.testcases.length)}${rows ? '' : '<tr><td>No Test Cases</td></tr>'}</tbody></table></div>`;
  }

  function folderCases(id) {
    return [...form().querySelectorAll('[data-scope-ancestors]')].filter(row => JSON.parse(row.dataset.scopeAncestors).includes(id)).flatMap(row => [...row.querySelectorAll('[name=case]:not(:disabled)')]);
  }

  function syncTree() {
    form()?.querySelectorAll('[data-scope-ancestors]').forEach(row => {
      row.hidden = JSON.parse(row.dataset.scopeAncestors).some(id => collapsedFolders.has(id));
    });
    form()?.querySelectorAll('[data-scope-toggle]').forEach(button => {
      const expanded = !collapsedFolders.has(button.dataset.scopeToggle);
      button.setAttribute('aria-expanded',String(expanded));
    });
    form()?.querySelectorAll('[data-scope-folder]').forEach(input => {
      const cases = folderCases(input.dataset.scopeFolder);
      services.updateFolderCheck(input,cases,c => c.checked);
      input.disabled = !cases.length;
    });
  }

  function sync() {
    query('[data-drawer-save]').hidden = query('[data-drawer-discard]').hidden = page === 'dut';
    query('[data-drawer-save]').setAttribute('aria-busy',String(saving));
    query('[data-drawer-save]').disabled = saving || loading || locked() || !dirty() || (!task.id && !form()?.dataset.nameReady);
    query('[data-drawer-save]').textContent = task.id ? 'Save' : 'Create';
    query('[data-drawer-discard]').disabled = saving || loading || !dirty();
    query('[data-drawer-status]').textContent = saving ? 'Saving…' : dirty() ? 'Unsaved changes' : '';
  }

  async function permitLeave() {
    if (saving || loading) return false;
    if (!dirty()) return true;
    const dialog = document.createElement('dialog');
    dialog.className = 'task-drawer-confirm';
    dialog.setAttribute('aria-labelledby', 'drawer-confirm-title');
    dialog.innerHTML = '<h2 id="drawer-confirm-title">Unsaved changes</h2><p>Save changes before leaving this page?</p><form method="dialog"><div class="form-actions dialog-commands"><button autofocus value="stay" class="dialog-back">Back</button><button value="save" class="primary">Save</button><button value="discard">Discard</button></div></form>';
    document.body.append(dialog);
    dialog.showModal();
    const answer = await new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), {once:true}));
    dialog.remove();
    if (answer === 'save') return save();
    return answer === 'discard';
  }

  function input(name, label, value, type = 'text') {
    return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${escape(value)}" autocomplete="${type === 'password' ? 'new-password' : 'off'}"></label>`;
  }

  function connectionPortRow(port) {
    return `<div class="connection-lan-row"><span>BMC IP:</span><input name="lan_ip" aria-label="BMC IP" placeholder="BMC IP" value="${escape(port.ip)}"><input type="number" min="0" max="15" name="lan_channel" aria-label="IPMI channel" title="IPMI channel" placeholder="channel" value="${escape(port.ipmi_channel)}"><button type="button" data-remove-port title="Remove LAN Port" aria-label="Remove LAN Port">&times;</button></div>`;

  }

  function legacyConnectionForm(settings) {
        const port = settings.dut_connect_cmd?.match(/^telnet\s+(?:0|localhost)\s+(.+)$/)?.[1] || '';
        const group = (label, fields) => '<details class="connection-group" open><summary>' + label + '</summary><div class="fields">' + fields + '</div></details>';
        return '<form>' +
          group('BMC', input('host','BMC IP',settings.host) +
            input('username','BMC User',settings.username) + input('password','BMC Password',settings.password,'password')) +
          group('Console Server', input('cs_host','Server IP',settings.cs_host) +
            input('cs_username','Server User',settings.cs_username) + input('cs_password','Server Password',settings.cs_password,'password') +
            input('console_port','Console Port',port)) +
          group('DUT OS', input('dut_os_username','DUT User',settings.dut_os_username) +
            input('dut_os_password','DUT Password',settings.dut_os_password,'password')) +
          '</form>' + (settings.dut_connect_cmd && !port ? '<p class="help">An existing custom console command is configured. Leave Console Port empty to retain it. Entering a port replaces it with telnet 0 &lt;port&gt;.</p>' : '');
  }

  function connectionForm(settings, hints) {
    const port = settings.dut_connect_cmd?.match(/^telnet\s+(?:0|localhost)\s+(.+)$/)?.[1] || '';
    const field = (name,label,type='text',value=settings[name]) => {
      const mask = type==='password';
      const placeholder = hints[name]===undefined ? label : mask ? '********' : hints[name];
      const title = hints[name]===undefined ? '' : ' title="Double-click an empty field to apply the suggested value"';
      return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${escape(value)}" placeholder="${escape(placeholder)}"${title} ${type==='number'?'min="1" max="65535"':''} autocomplete="${mask?'new-password':'off'}"></label>`;
    };
    const group = (label, fields) => '<details class="connection-group" open><summary>'+label+'</summary><div class="fields">'+fields+'</div></details>';
    const ports=settings.lan_ports.length?settings.lan_ports:[{}];
    const lan='<div class="connection-ports">'+ports.map(connectionPortRow).join('')+'</div><button type="button" data-add-port>Add LAN Port</button>';
    return '<form>'+group('BMC',field('username','BMC User')+field('password','BMC Password','password')+lan)+
      group('Console Server',field('cs_username','Server User')+field('cs_password','Server Password','password')+field('cs_host','Server IP')+field('cs_port','SSH Port','number')+field('console_port','Console Port','text',port))+
      group('DUT OS',field('dut_os_username','DUT User')+field('dut_os_password','DUT Password','password')+field('dut_os_host_ip','DUT IP')+field('dut_os_ssh_port','SSH Port','number')+field('dut_os_prompt_regex','Shell Prompt'))+
      '</form>'+(settings.dut_connect_cmd&&!/^telnet\s+(?:0|localhost)\s+/.test(settings.dut_connect_cmd)?'<p class="help">Leave Console Port empty to retain the existing custom command.</p>':'');
  }

  function connectionPayload() {
    const payload={...settings,...Object.fromEntries(new FormData(form()))};
    delete payload.lan_ip;
    delete payload.lan_channel;
    const originalPort=settings.dut_connect_cmd?.match(/^telnet\s+(?:0|localhost)\s+(.+)$/)?.[1]||'';
    if(payload.console_port!==originalPort){
      const port=payload.console_port.trim();
      if(port && (!/^\d+$/.test(port)||Number(port)<1||Number(port)>65535))throw Error('Console Port must be between 1 and 65535.');
      payload.dut_connect_cmd=port?'telnet 0 '+port:'';
    }
    delete payload.console_port;
    if(!Array.isArray(settings.lan_ports)){
      if(payload.host&&!/^https?:\/\//i.test(payload.host))payload.host='https://'+payload.host.trim();
      return payload;
    }
    payload.lan_ports=Array.from(form().querySelectorAll('.connection-lan-row'),row=>{
      const ip=row.querySelector('[name=lan_ip]').value.trim(),channel=row.querySelector('[name=lan_channel]').value;
      return {ip,ipmi_channel:channel===''?null:Number(channel)};
    });
    if(payload.lan_ports.length===1&&!payload.lan_ports[0].ip&&payload.lan_ports[0].ipmi_channel===null)payload.lan_ports=[];
    return payload;
  }

  const captures = new Map();
  async function renderDut(content, id) {
    const url = '/api/tasks/' + encodeURIComponent(id) + '/dut-config';
    const view = document.createElement('div');
    view.className = 'dut-config';
    content.append(view);
    const pending = captures.get(id);
    let data = await services.api(url);
    const tableRows = rows => rows.map(row => `<tr><th scope="row">${escape(row.name)}</th><td data-no-translate>${escape(row.value)}</td>${row.source ? '<td>'+escape(row.source)+'</td>' : ''}</tr>`).join('');

    function draw() {
      const {capture, history, latest, active} = data;
      const options = history.map(entry => `<option value="${entry.id}" ${entry.id === capture?.id ? 'selected' : ''}>${escape(entry.captured_at.slice(0,19).replace('T',' '))} · #${entry.id}${entry.id === latest ? ' (Latest)' : ''}</option>`).join('');
      view.innerHTML = `<div class="dut-actions"><button type="button" class="primary" ${active ? 'disabled' : ''}>Get DUT Config</button>
        ${capture ? '<select aria-label="Capture time (Taipei)" data-no-translate>'+options+'</select>' : ''}</div>
        <div role="status" class="help">${active ? 'Capture is unavailable while this Plan is running.' : ''}</div>
        <div role="alert"></div>`;
      if (!capture) {
        view.insertAdjacentHTML('beforeend','<h2>No DUT Config yet</h2><p class="help">Get DUT Config reads the BMC and DUT OS from the saved Connection. Each capture is saved with this Task.</p>');
      } else {
        const targets = Object.entries(capture.targets).filter(([,value]) => value).map(([key,value]) => escape(key)+' '+escape(value)).join(' · ');
        const missing = capture.summary.filter(row => row.value === 'N/A').length;
        view.insertAdjacentHTML('beforeend', `<p class="help" data-no-translate>Taipei (UTC+8) · ${targets}</p>
          ${capture.warnings.length || missing ? `<details class="dut-warning"><summary>Partial inventory · ${missing} of ${capture.summary.length} fields unavailable</summary>
            ${capture.warnings.map(w => '<p>'+escape(w)+'</p>').join('')}<p>N/A indicates that no valid value was returned.</p></details>` : ''}
          <table aria-label="Test summary"><thead><tr><th>Test summary</th><th>Value</th><th>Source</th></tr></thead><tbody>${tableRows(capture.summary)}</tbody></table>
          ${capture.sections.map(group => `<details><summary>${escape(group.name.replaceAll('_',' '))}</summary><table><tbody>${tableRows(group.rows)}</tbody></table></details>`).join('')}`);
      }
      view.querySelector('button').onclick = () => {
        if (!captures.has(id)) {
          captures.set(id, services.api(url, 'POST', {latest}).finally(() => captures.delete(id)));
        }
        load(captures.get(id), true);
      };
      const picker = view.querySelector('select');
      if (picker) picker.onchange = () => load(services.api(url + '?capture=' + picker.value), false);
    }

    async function load(request, collecting) {
      view.querySelectorAll('button,select').forEach(el => el.disabled = true);
      view.querySelector('[role=alert]').textContent = '';
      view.querySelector('[role=status]').textContent = collecting ? 'Reading DUT Config… You can close this window.' : 'Loading capture…';
      try {
        data = await request;
        draw();
        if (view.isConnected) content.scrollTop = 0;
      } catch (error) {
        if (collecting) {
          try { data = await services.api(url); } catch { /* Keep the displayed capture. */ }
        }
        draw();
        view.querySelector('[role=alert]').textContent = error.message;
      }
    }
    draw();
    if (captures.has(id) || pending) load(captures.get(id) || pending, true);
  }

  async function render() {
    loading = true;
    query('[data-drawer-content]').setAttribute('aria-busy', 'true');
    query('[data-drawer-error]').textContent = '';
    try {
      const content = query('[data-drawer-content]');
      content.replaceChildren();
      baseline = '';
      if (page === 'overview') {
        const options = await services.api('/api/tasks/options');
        content.innerHTML = TaskManagement.form(options.projects, task.id ? task : null, options.owners);
        TaskManagement.bindForm(options.projects, services.api, 'Note', sync, true);
        form().querySelectorAll(':scope > .help, .task-fw-editor > .help').forEach(element => element.remove());
        form().querySelector('h2').remove();
        if (task.id) form().elements.notes.closest('label').remove();
        else form().elements.notes.closest('label').querySelector('span').textContent = 'Note';
        form().querySelector('.form-actions').remove();
        for (const name of ['task_type','plan_id','task_status','owner']) form().elements[name].closest('label').classList.remove('full');
        form().elements.name.closest('label').hidden = Boolean(task.id);
        const start = form().elements.start_date.closest('label');
        start.before(form().elements.owner.closest('label'), form().elements.task_status.closest('label'));
        const reference = form().querySelector('.task-reference-fields');
        const request = form().elements.idesign_request_id.closest('label');
        const link = form().elements.idesign_hyperlink.closest('label');
        request.querySelector('span').textContent = 'iDesign Request ID';
        link.querySelector('span').textContent = 'iDesign Link';
        reference.replaceWith(request, link);
        if (task.id) for (const [name, title] of [['start_date','Plan Start Date'],['end_date','Plan End Date'],['actual_start_date','Actual Start Date'],['actual_end_date','Actual End Date'],['task_status','Status']]) {
          const input = form().elements[name], field = document.createElement('input');
          input.hidden = true;
          field.readOnly = true;
          field.dataset.drawerField = name;
          field.id = 'drawer-field-' + name;
          input.closest('label').htmlFor = field.id;
          field.setAttribute('aria-label',title);
          field.setAttribute('aria-haspopup','dialog');
          field.title = 'Click or press Enter to edit';
          field.value = input.value;
          field.placeholder = '—';
          input.after(field);
        }
      } else if (page === 'note') {
        const result = await services.api(`/api/tasks/${task.id}/history`);
        content.innerHTML = `<form><label class="field"><span>Note</span><textarea name="notes" rows="6">${escape(task.setup.notes || '')}</textarea></label></form><section class="task-drawer-history">${TaskManagement.historyList(result.history)}</section>`;
        const history = content.querySelector('.task-history');
        history.setAttribute('aria-label','Note records');
        history.querySelector('h2').textContent = 'Note records';
        history.querySelectorAll('th').forEach(th => {if (th.textContent === 'History') th.textContent = 'Note';});
        const emptyHistory = history.querySelector('.help');
        if (emptyHistory) emptyHistory.textContent = 'No Notes yet.';
      } else if (page === 'dut') {
        await renderDut(content,task.id);
      } else if (task.task_type !== 'Test') {
        content.innerHTML = `<p class="help">${page === 'scope' ? 'Scope' : 'Connection'} is available for Test Tasks. This is a Plan Task.</p>`;
      } else if (page === 'connection') {
        settings = await services.api(`/api/tasks/${task.id}/settings`);
        if(!Array.isArray(settings.lan_ports)){
          content.innerHTML=legacyConnectionForm(settings);
        }else{
        const hints=await services.api(`/api/tasks/${task.id}/connection-hints`);
        content.innerHTML=connectionForm(settings,hints);
        function validateChannels(){
          const fields=Array.from(form().querySelectorAll('[name=lan_channel]'));
          for(const field of fields){
            const duplicate=field.value!==''&&fields.some(other=>other!==field&&other.value!==''&&other.valueAsNumber===field.valueAsNumber);
            field.setCustomValidity(duplicate?'This IPMI channel is already used.':'');
          }
        }
        form().addEventListener('input',event=>{if(event.target.name==='lan_channel')validateChannels();});
        form().addEventListener('dblclick',event=>{
          const field=event.target;
          if(!field.matches('input:enabled')||locked()||field.readOnly||field.value!==''||!Object.hasOwn(hints,field.name))return;
          field.value=hints[field.name];
          field.dispatchEvent(new Event('input',{bubbles:true}));
        });
        form().addEventListener('click',event=>{
          const control=event.target.closest('[data-add-port],[data-remove-port]');
          if(!control||locked()||saving)return;
          const ports=form().querySelector('.connection-ports');
          if(control.hasAttribute('data-add-port')){
            if(ports.children.length>=16){query('[data-drawer-error]').textContent='A maximum of 16 LAN ports is supported.';return;}
            ports.insertAdjacentHTML('beforeend',connectionPortRow({}));
            ports.lastElementChild.querySelector('input').focus();
          }else{
            control.closest('.connection-lan-row').remove();
          }
          validateChannels();sync();
        });
        }
        form().addEventListener('invalid', event => {
          const group = event.target.closest('details');
          if (group) group.open = true;
        }, true);
      } else {
        summary = await services.api(`/api/tasks/${task.id}/summary`);
        const project = services.projects().find(p => p.plans.some(plan => plan.id === task.plan_id));
        const plan = project?.plans.find(p => p.id === task.plan_id);
        if (!plan) throw Error('The Task Plan was not found. Reload and try again.');
        const included = new Set(summary.testcases.map(c => c.id));
        content.innerHTML = '<form>' + services.scopeToolsMarkup() + scopeTree(plan, included) + '</form>';
        updateCount();
      }
      if (page==='connection' && task.execution_phase==='Interrupted') {
        for (const field of content.querySelectorAll('[name=lan_ip],[name=lan_channel],[name=cs_host],[name=console_port],[name=dut_os_host_ip],[data-add-port],[data-remove-port]')) {
          if (field.matches('input')) field.readOnly=true;
          else field.disabled=true;
        }
        content.insertAdjacentHTML('afterbegin','<p class="notice">Interrupted. DUT addresses and Console Port remain reserved.</p>');
      }
      if (form() && locked()) {
        const fieldset = document.createElement('fieldset');
        fieldset.disabled = true;
        fieldset.append(...form().childNodes);
        form().append(fieldset);
        content.insertAdjacentHTML('afterbegin','<p class="notice">Execution is active. These settings are locked.</p>');
      }
      content.dataset.page = page;
      content.scrollTop = 0;
      baseline = snapshot();
    } catch (error) {
      query('[data-drawer-content]').innerHTML = '<p class="help">This page could not be loaded.</p><button type="button" data-drawer-retry>Retry</button>';
      query('[data-drawer-error]').textContent = error.message.replace(/\bHistory\b/g, 'Note');
      baseline = '';
    } finally {
      host.querySelectorAll('[data-drawer-tab]').forEach(link => {
        if (link.dataset.drawerTab === page) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      });
      query('[data-drawer-content]').setAttribute('aria-labelledby', query('[data-drawer-tab]') ? 'drawer-tab-' + page : 'task-drawer-title');
      loading = false;
      query('[data-drawer-content]').setAttribute('aria-busy', 'false');
      sync();
    }
  }

  function updateCount() {
    const tools = query('.scope-selection-tools');
    if (!tools) return;
    const cases = [...form().querySelectorAll('[name=case]')];
    const selectable = cases.filter(input => !input.disabled);
    const all = selectable.length > 0 && selectable.every(input => input.checked);
    services.updateScopeTools(tools,cases.filter(input => input.checked).length,selectable.length,all,locked());
    syncTree();
  }

  function overviewPayload() {
    const values = Object.fromEntries(new FormData(form()));
    const keys = ['start_date','end_date','actual_start_date','actual_end_date','owner','task_status'];
    const setup = Object.fromEntries(keys.map(key => [key, values[key]]));
    Object.assign(setup, TaskManagement.metadataValues(form()));
    const payload = {setup, expected_idesign: task.setup.idesign || {}, expected_fw_package: task.setup.fw_package || []};
    keys.forEach(key => {payload['expected_' + key] = task.setup[key] || (key === 'owner' ? 'TBD' : key === 'task_status' ? 'New' : '');});
    return payload;
  }

  async function save() {
    if (saving || loading || locked() || !form()) return false;
    if (!form().reportValidity()) return false;
    query('[data-drawer-error]').textContent = '';
    saving = true; sync();
    host.inert = true;
    try {
      let payload, url = `/api/tasks/${task.id}`, method = 'PATCH';
      if (!task.id) {
        const values = Object.fromEntries(new FormData(form()));
        if (!form().dataset.nameReady) throw Error('Select Task Type, Project, SKU and Plan first.');
        const setup = Object.fromEntries(['start_date','end_date','actual_start_date','actual_end_date','owner','task_status','notes'].map(key => [key,values[key] || '']));
        setup.task_status = setup.start_date && setup.end_date ? 'New' : 'Not Scheduled';
        Object.assign(setup, TaskManagement.metadataValues(form()));
        payload = {task_type:values.task_type,project_id:values.project_id,sku_id:values.sku_id || null,plan_id:values.task_type === 'Test' ? values.plan_id : null,setup};
        url = '/api/tasks';method = 'POST';
      }
      else if (page === 'overview') payload = overviewPayload();
      else if (page === 'note') {
        const latest = (await services.api('/api/tasks')).tasks.find(item => item.id === task.id);
        if (!latest || (latest.setup.notes || '') !== (task.setup.notes || '')) throw Error('The Note changed. Discard changes to reload before editing again.');
        payload = {setup:{notes:form().elements.notes.value}};
      }
      else if (page === 'scope') {
        payload = {testcases:[...form().querySelectorAll('[name=case]:checked')].map(input => input.value)};
        if (summary.testcases.some(c => !payload.testcases.includes(c.id)) && !window.confirm('Remove the unchecked cases and their current Task results and logs?')) return false;
        url += '/testcases/import'; method = 'POST';
      } else if (page === 'connection') {
        const latest = await services.api(`/api/tasks/${task.id}/settings`);
        if (JSON.stringify(latest) !== JSON.stringify(settings)) throw Error('Connection settings changed. Discard changes to reload before editing again.');
        payload = connectionPayload();
        url += '/settings'; method = 'PUT';
      } else return false;
      const response = await services.api(url, method, payload);
      const createdId = !task.id ? response.id : null;
      baseline = snapshot();
      await services.updated();
      if (createdId) {
        remove();
        await openTask(createdId);
        services.toast('Task created.');
        return true;
      }
      const result = await services.api('/api/tasks');
      task = result.tasks.find(item => item.id === task.id);
      if (!task) {remove(); return true;}
      await render();
      services.toast('Task changes saved.');
      return true;
    } catch (error) {
      query('[data-drawer-error]').textContent = error.message.replace(/\bHistory\b/g, 'Note');
      return false;
    } finally {
      saving = false;
      if (host) {
        host.inert = false;
        sync();
      }
    }
  }

  function remove() {
    host?.remove(); host = null; baseline = ''; task = null;
    (origin?.isConnected ? origin : document.querySelector('[data-action="execution-connection"]'))?.focus({preventScroll:true});
  }

  async function open(id, initialPage = 'overview') {
    if (opening) return;
    opening = true;
    try {await openTask(id, initialPage);} finally {opening = false;}
  }

  async function openTask(id, initialPage) {
    if (host && !await permitLeave()) return;
    const requestedHash = location.hash;
    const result = id ? await services.api('/api/tasks') : null;
    if (location.hash !== requestedHash) return;
    const selected = id ? result.tasks.find(item => item.id === id) : {id:null,name:'New Task',task_type:'New',setup:{},locked:false};
    if (!selected) throw Error('Task not found. It may have been removed.');
    origin = document.activeElement;
    host?.remove();
    task = selected; page = initialPage; baseline = '';collapsedFolders = new Set();
    const standalone = ['connection','dut'].includes(initialPage);
    host = document.createElement('dialog');
    host.className = 'task-info-drawer';
    if (standalone) host.classList.add('task-connection-dialog');
    host.setAttribute('aria-labelledby','task-drawer-title');
    const visiblePages = !task.id ? pages.filter(([key]) => key === 'overview') : task.task_type === 'Test' ? pages : pages.filter(([key]) => ['overview','note'].includes(key));
    host.innerHTML = `<header class="task-drawer-heading"><div><h1 id="task-drawer-title" data-no-translate>${escape(task.name)}</h1><span class="help" data-no-translate>${escape(task.task_type)} Task · ${escape(task.project_name)} / ${escape(task.sku_name || '—')}</span></div></header><div class="task-drawer-body"><nav class="sidebar-navigation" aria-label="Task Info">${visiblePages.map(([key,label]) => `<a href="#task-drawer-content" id="drawer-tab-${key}" data-drawer-tab="${key}" aria-controls="task-drawer-content">${label}</a>`).join('')}</nav><section id="task-drawer-content" data-drawer-content role="region"></section></div><div data-drawer-error role="alert" class="task-drawer-error"></div><footer><span data-drawer-status role="status" class="help"></span><div class="actions dialog-commands"><button type="button" class="primary" data-drawer-save>Save</button><button type="button" data-drawer-discard>Discard</button><button type="button" data-drawer-close>Close</button></div></footer>`;
    if (standalone) {
      const title = initialPage === 'dut' ? 'DUT Config' : 'Connection';
      query('.task-drawer-heading h1').textContent = title;
      query('.task-drawer-heading .help').textContent = task.name;
      query('[data-drawer-close]').setAttribute('aria-label','Close ' + title);
      query('nav').remove();
    }
    document.body.append(host);
    host.addEventListener('cancel', event => {event.preventDefault();close();});
    host.showModal();
    if (!task.id) query('.task-drawer-heading .help').textContent = 'Choose Task Type, Project and assignment';
    host.addEventListener('input', event => {event.stopPropagation();if (!event.target.hasAttribute('data-scope-folder')) updateCount();sync();});
    host.addEventListener('change', event => {
      event.stopPropagation();
      if (event.target.hasAttribute('data-scope-folder')) {
        const id=event.target.dataset.scopeFolder;
        folderCases(id).forEach(input => input.checked = event.target.checked);
      }
      updateCount();sync();
    });
    host.addEventListener('submit', event => {event.preventDefault();event.stopPropagation();save();});
    host.addEventListener('click', event => {
      event.stopPropagation();
      const row = event.target.closest('.scope-picker tr');
      const toggle = row?.querySelector('[data-scope-toggle]');
      if(row&&!services.folderDisclosureHit(row,event,toggle)){
        const box=row.querySelector('input');
        if(box&&!event.target.closest('input')&&!box.matches(':disabled')&&!saving&&!loading)box.click();
        return;
      }
      const control = services.folderDisclosureHit(row,event,toggle) ? toggle : event.target.closest('button:not([data-scope-toggle]), [data-drawer-field], [data-drawer-tab]');
      if (control?.hasAttribute('data-drawer-tab')) event.preventDefault();
      if (!control || control.matches(':disabled') || saving || loading) return;
      act(control).catch(error => {query('[data-drawer-error]').textContent = error.message.replace(/\bHistory\b/g, 'Note');});
    });
    host.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.hasAttribute('data-drawer-field')) {
        event.preventDefault();event.target.click();return;
      }
      const tab = event.target.closest('[data-drawer-tab]');
      if (!tab || !['ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const buttons = [...host.querySelectorAll('[data-drawer-tab]')], index = buttons.indexOf(tab);
      const next = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1) : buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length];
      next.click();
    });
    await render();query('[data-drawer-close]').focus();
  }

  async function act(button) {
    if (button.dataset.drawerField) {
      const field = button.dataset.drawerField;
      if (!await permitLeave()) return;
      if (dirty()) await render();
      const control = query(`[data-drawer-field="${field}"]`);
      const editedId = task.id;
      return TaskManagement.openCellEditor(control, {task, field, api:services.api, toast:services.toast, updated:async () => {
        await services.updated();
        const latest = (await services.api('/api/tasks')).tasks.find(item => item.id === editedId);
        if (!host || task.id !== editedId) return;
        if (!latest) {remove();return;}
        task = latest;await render();query(`[data-drawer-field="${field}"]`)?.focus();
      }});
    }
    if (button.hasAttribute('data-scope-toggle')) {
      const id = button.dataset.scopeToggle;
      collapsedFolders.has(id) ? collapsedFolders.delete(id) : collapsedFolders.add(id);
      syncTree();return;
    }
    if (button.hasAttribute('data-drawer-close')) return close();
    if (button.hasAttribute('data-drawer-save')) return save();
    if (button.hasAttribute('data-drawer-discard')) {
      if (!task.id) return render();
      const latest = (await services.api('/api/tasks')).tasks.find(item => item.id === task.id);
      if (!latest) {remove();return;}
      task = latest;
      return render();
    }
    if (button.hasAttribute('data-drawer-retry')) return render();
    if (button.dataset.drawerTab && button.dataset.drawerTab !== page) {
      if (!await permitLeave()) return;
      page = button.dataset.drawerTab;await render();query('[data-drawer-tab="' + page + '"]').focus();
    }
    if (button.dataset.scopeSelect) {
      form().querySelectorAll('[name=case]:not(:disabled)').forEach(input => input.checked = button.dataset.scopeSelect === 'all');
      updateCount();sync();
    }
  }

  async function close() {if (await permitLeave()) remove();}
  async function leave() {if (!host) return true;if (!await permitLeave()) return false;remove();return true;}
  window.addEventListener('beforeunload', event => {if (dirty() || saving) {event.preventDefault();event.returnValue = '';}});
  return {configure: value => {services = value;}, open, leave, dirty};
})();
