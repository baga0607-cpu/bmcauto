const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

test('Execution projects the Plan order onto scope and selects folder contents', async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:800}});
    const folders = [
      {id:'folder', name:'Folder', parent_id:null, position:0},
      {id:'nested', name:'Nested', parent_id:'folder', position:0},
      {id:'excluded', name:'Outside scope', parent_id:null, position:1}
    ];
    const cases = [
      ['root',null], ['leaf','nested'], ['first','folder'], ['out','excluded']
    ].map(([id,folder_id])=>({id,folder_id,tc_name:'RF-01-001 '+id,automation:'automatic',
      script_kind:'single',status:'TBD',selected:false}));
    const task = {id:'task',name:'Nightly',plan_id:'plan',task_type:'Test',project_id:'project',
      testcases:[cases[1],cases[0],cases[2]],execution_active:false};
    cases[0].duration_ms=90000;
    const plan = {id:'plan',name:'Plan',folders,testcases:cases,tasks:[task],
      tree_order:{'':['root','folder:folder'],'folder':['first','folder:nested']}};
    const project = {id:'project',name:'Project',plans:[plan]};
    const secondTask={...task,id:'second',name:'Second task',testcases:[]};
    const changes = [];
    let releaseOldLog;
    let holdOldLog = true;
    const oldLogGate = new Promise(resolve => { releaseOldLog = resolve; });
    await page.route('http://execution.test/**', async route => {
      const url = new URL(route.request().url()).pathname;
      if (!url.startsWith('/api/')) return route.fulfill({path:path.join(__dirname,'../static',url==='/'?'index.html':url.slice(1))});
      if (url==='/api/tasks/task/selection') {
        const patch = route.request().postDataJSON().changes;
        changes.push(patch);
        for (const c of task.testcases) if (c.id in patch) c.selected=patch[c.id];
        return route.fulfill({json:{}});
      }
      if (url.endsWith('/logs')) {
        if (holdOldLog && url==='/api/tasks/task/testcases/root/logs') {
          holdOldLog=false;
          await oldLogGate;
        }
        return route.fulfill({json:{log_text:'Evidence '+url}});
      }
      if (url.endsWith('/report-preview')) return route.fulfill({json:{html:'<p>Report '+url+'</p>'}});
      if (url.endsWith('/definition')) return route.fulfill({json:{metadata:{parameters:{},test_method:[]},settings:{}}});
      const data = {'/api/projects':{projects:[project]},'/api/tasks':{tasks:[task,secondTask]},'/api/tasks/task/summary':task,'/api/tasks/second/summary':secondTask};
      assert.ok(url in data,url);
      return route.fulfill({json:data[url]});
    });
    await page.goto('http://execution.test/#/execution');
    const table = page.locator('.execution-case-table');
    await table.waitFor();
    const reportButton=page.locator('.execution-toolbar [data-action=execution-report-preview]');
    assert.equal(await reportButton.isDisabled(),true);
    const rootRow=page.locator('[data-execution-case=root]');
    await Promise.all([page.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/tasks/task/testcases/root/logs')),rootRow.focus()]);
    // The same Case ID may appear in another Task while the old log request is still pending.
    secondTask.testcases=[cases[0]];
    await page.locator('#execution-task-select').selectOption('second');
    await page.locator('[data-execution-task-id=second] [data-execution-case=root]').focus();
    const log=page.locator('.execution-log-pane [data-execution-events] tr td:last-child');
    await page.waitForFunction(()=>document.querySelector('[data-execution-events] td:last-child')?.textContent==='Evidence /api/tasks/second/testcases/root/logs');
    releaseOldLog();
    const settings=page.locator('.execution-toolbar').getByRole('button',{name:'Settings'});
    await settings.click();
    await reportButton.click();
    const frame=page.frameLocator('.report-preview-frame');
    await frame.getByText('Report /api/tasks/second/testcases/root/report-preview',{exact:true}).waitFor();
    await page.locator('[data-preview-close]').click();
    assert.equal(await log.innerText(),'Evidence /api/tasks/second/testcases/root/logs');
    assert.deepEqual(changes,[]);
    await page.locator('#execution-task-select').selectOption('task');
    await page.locator('[data-execution-task-id=task] [data-execution-case=root]').waitFor();
    const rows = () => table.locator('tbody tr').evaluateAll(items=>items.map(row=>row.dataset.executionCase??'folder:'+row.dataset.executionFolder));
    assert.deepEqual(await rows(),['folder:','root','folder:folder','first','folder:nested','leaf']);
    assert.equal(await table.locator('thead,[draggable=true]').count(),0);
    assert.equal(await page.locator('[data-action=execution-select-all],[data-action=execution-run-one]').count(),0);
    const header = page.locator('.execution-task-header');
    const positions = await header.locator('.plan-current>span,select,[data-execution-total]').evaluateAll(
      items=>items.map(item=>item.getBoundingClientRect().left));
    assert.ok(positions[0]<positions[1] && positions[1]<positions[2]);
    assert.equal(await header.locator('.plan-current>span').textContent(),'EXECUTION');
    const actual=header.locator('[data-execution-total]');
    const nr=table.locator('[data-execution-case=first] [data-action=execution-annotation]');
    assert.equal(await nr.innerText(),'NR');
    for(const theme of ['light']){
      await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      assert.deepEqual(await nr.evaluate(b=>[getComputedStyle(b).backgroundColor,getComputedStyle(b).color]),
        ['rgb(229, 229, 229)','rgb(23, 23, 23)']);
    }
    assert.equal(await actual.innerText(),'00:01:30');
    assert.equal(await header.getByText(/estimate/i).count(),0);
    assert.equal(await table.locator('[data-execution-case=root] [data-execution-time]').innerText(),'00:01:30');
    assert.equal(await table.locator('[data-execution-case=first] [data-execution-time]').innerText(),'--:--:--');
    const headerBox=await header.boundingBox();
    const toolbarBox=await page.locator('.execution-toolbar').boundingBox();
    assert.ok(Math.abs(toolbarBox.y-headerBox.y-headerBox.height)<1,'Toolbar directly follows the header');
    const originalViewport=page.viewportSize();
    for(const width of [1024,1440,1920]){
      await page.setViewportSize({...originalViewport,width});
      const [controls,logHeader,cases,logBody]=await Promise.all(
        ['.execution-toolbar','.execution-log-pane header','.execution-case-scroll','.execution-log-body'].map(selector=>page.locator(selector).boundingBox()));
      assert.ok(Math.abs(controls.y-logHeader.y)<=1,'Test log header aligns with the toolbar');
      assert.ok(Math.abs(controls.height-logHeader.height)<=1,'Both panel headers have the same height');
      assert.ok(Math.abs(cases.y-logBody.y)<=1,'Case list and log body start on the same line');
      assert.ok(controls.x+controls.width<=logHeader.x && controls.y+controls.height<=cases.y+1);
      for(const b of await page.locator('.execution-toolbar').getByRole('button').all()){
        const box=await b.boundingBox();
        assert.ok(box && box.x>=controls.x-1 && box.x+box.width<=controls.x+controls.width+1,
          'Toolbar button fits the case list at '+width+'px');
      }
      await settings.click();
      const popup=await page.locator('#execution-settings-menu').boundingBox();
      const trigger=await settings.boundingBox();
      assert.ok(popup && Math.abs(popup.x-trigger.x)<2 && Math.abs(popup.y-trigger.y-trigger.height)<6,
        JSON.stringify({width,trigger,popup}));
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize(originalViewport);
    const selected = async (action) => {
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/selection')),action()]);
    };
    const folder = table.locator('[data-execution-folder=folder]');
    const count=table.locator('.repository-folder-count');
    assert.equal(await count.innerText(),'(3)');
    await selected(()=>folder.locator('[data-execution-select]').check());
    const beforeCollapse=changes.length;
    await folder.locator('button').click();
    assert.equal(changes.length,beforeCollapse);
    assert.deepEqual(await rows(),['folder:','root','folder:folder']);
    assert.deepEqual(changes.at(-1),{first:true,leaf:true});
    assert.equal(await actual.innerText(),'00:01:30');
    await page.reload();
    await folder.waitFor();
    assert.equal(await folder.locator('button').getAttribute('aria-expanded'),'false');
    secondTask.testcases=cases.slice();
    await page.locator('#execution-task-select').selectOption('second');
    await page.waitForFunction(()=>document.querySelector('.repository-folder-count')?.textContent==='(4)');
    assert.equal(await folder.locator('button').getAttribute('aria-expanded'),'true');
    await page.locator('#execution-task-select').selectOption('task');
    await page.waitForFunction(()=>document.querySelector('.repository-folder-count')?.textContent==='(3)');
    assert.equal(await folder.locator('button').getAttribute('aria-expanded'),'false');
    await folder.locator('button').press('Enter');
    const rootCase=table.locator('[data-execution-case=root]');
    await selected(()=>rootCase.click({modifiers:['Control']}));
    assert.deepEqual(changes.at(-1),{root:true});
    assert.equal(await rootCase.getAttribute('aria-selected'),'true');
    await page.evaluate(()=>document.activeElement.blur());
    await page.mouse.move(page.viewportSize().width-2,4);
    for(const theme of ['light']){
      await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      const cells=await rootCase.locator('td').evaluateAll(nodes=>nodes.map(node=>{
        const style=getComputedStyle(node);
        return {background:style.backgroundColor,shadow:style.boxShadow,leftBorder:style.borderLeftWidth};
      }));
      assert.equal(cells[0].background,'rgba(0, 0, 0, 0)');
      assert.ok(cells.every(c=>c.background===cells[0].background));
      assert.equal(cells[0].shadow,'none');
      assert.equal(cells[0].leftBorder,'0px');
    }
    await selected(()=>rootCase.press('Enter'));
    await selected(()=>table.locator('[data-execution-case=first]').click({modifiers:['Shift']}));
    assert.deepEqual(changes.at(-1),{first:false});
    assert.equal(await table.locator('[data-action=execution-log],[data-action=execution-report-preview]').count(),0);
    await page.locator('#execution-filter').selectOption('operator');
    await table.getByText('No matching Test Cases.').waitFor();
    assert.equal(await count.innerText(),'(3)');
    await page.locator('#execution-filter').selectOption('all');
    plan.tree_order['']=['folder:folder','root'];
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(()=>document.querySelector('.execution-case-row')?.dataset.executionCase==='first');
    // Exercise all four glyphs on both pages using the actual rendered SVG and CSS.
    cases.forEach((c,i)=>{c.automation=['automatic','semi_automatic','manual','unclassified'][i];});
    const judgements = [
      ['Passed','PASS','rgb(234, 245, 237)','rgb(23, 99, 65)'],
      ['Failed','FAIL','rgb(252, 238, 240)','rgb(163, 38, 50)'],
      ['C-PASS','C-PASS','rgb(255, 244, 217)','rgb(119, 82, 10)'],
      ['Block','Block','rgb(229, 229, 229)','rgb(23, 23, 23)']
    ];
    cases.forEach((c,i)=>{c.status=judgements[i][0];});
    task.testcases=cases.slice();
    async function iconStyles(rowAttribute) {
      const result=[];
      for(const c of cases){
        const svg=page.locator(`[${rowAttribute}="${c.id}"] .automation-tag svg`).first();
        result.push(await svg.evaluate(el=>{
          const style=getComputedStyle(el);
          const detail=el.querySelector('.automation-hub,.automation-question');
          return {width:style.width,height:style.height,fill:style.fill,color:style.color,
            detail:detail&&[getComputedStyle(detail).fill,getComputedStyle(detail).stroke]};
        }));
      }
      return result;
    }
    await page.reload();
    const executionIcons=await iconStyles('data-execution-case');
    for (const theme of ['light']) {
      await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      for (const [i,c] of cases.entries()) {
        const button=table.locator(`[data-execution-case="${c.id}"] [data-action=execution-annotation]`);
        assert.equal(await button.innerText(),judgements[i][1]);
        const style=await button.evaluate(el=>{
          const css=getComputedStyle(el);
          return {background:css.backgroundColor,color:css.color,rounded:parseFloat(css.borderRadius)>=el.offsetHeight/2};
        });
        assert.deepEqual(style,{background:judgements[i][2],color:judgements[i][3],rounded:true});
      }
    }
    async function treeOffsets(view) {
      const positions={};
      for(const [kind,ids] of [['folder',['','folder','nested']],['case',['root','first','leaf']]]){
        for(const id of ids){
          const row=page.locator(`[data-${view}-${kind}="${id}"]`).first();
          positions[kind+':'+id]=await row.evaluate((el,kind)=>{
            const origin=el.cells[0].getBoundingClientRect().left;
            const left=node=>node.getBoundingClientRect().left-origin;
            if(kind==='case')return [left(el.querySelector('.automation-tag')),left(el.querySelector('.plan-case-caption'))];
            const label=el.querySelector('.execution-folder-name,.repository-folder-name');
            const range=document.createRange();
            range.selectNodeContents(label.querySelector('strong')||label.lastChild);
            return [left(el.querySelector('.plan-folder-toggle-icon')),left(label.querySelector('svg')),left(range)];
          },kind);
        }
      }
      return positions;
    }
    const executionOffsets=await treeOffsets('execution');
    async function rowStyles(view){
      const row=page.locator(`[data-${view}-case="first"]`).first();
      const folder=page.locator(`[data-${view}-folder="nested"]`).first();
      await row.click();
      await folder.hover();
      const styles=[];
      for(const theme of ['light']){
        await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
        styles.push(await row.locator('td').first().evaluate(td=>getComputedStyle(td).backgroundColor),
          await folder.locator('td').first().evaluate(td=>getComputedStyle(td).backgroundColor),
          await folder.locator('strong').first().evaluate(el=>getComputedStyle(el).lineHeight));
      }
      await page.evaluate(()=>document.documentElement.dataset.theme='light');
      return styles;
    }
    const executionStyles=await rowStyles('execution');
    await page.goto('http://execution.test/#/project/project/plans');
    assert.deepEqual(executionIcons,await iconStyles('data-plan-case'));
    const planOffsets=await treeOffsets('plan');
    for(const key of Object.keys(planOffsets))assert.deepEqual(executionOffsets[key],planOffsets[key].map(x=>x+17));
    assert.equal(executionStyles[0],'rgba(0, 0, 0, 0)');
    assert.equal(executionStyles[2],(await rowStyles('plan'))[2]);
    for(const glyph of executionIcons){
      assert.equal(glyph.width,'20px');
      assert.equal(glyph.height,'20px');
      assert.equal(glyph.fill,glyph.color);
    }
  } finally {
    await browser.close();
  }
});
