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
    cases[0].tc_name='RF-01-005 Redfish Protocol Version and '+ 'extended title '.repeat(5).trim();
    cases[0].parameter_count=1;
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
      if (url==='/api/tasks/options') return route.fulfill({json:{projects:[project]}});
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
        return route.fulfill({json:require('./execution_preview_fixture.cjs').preview(url,'Operation '+url)});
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
    const reportButton=page.locator('.execution-log-summary [data-action=execution-report-preview]');
    assert.equal(await reportButton.isDisabled(),true);
    const rootRow=page.locator('[data-execution-case=root]');
    await Promise.all([page.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/tasks/task/testcases/root/logs')),rootRow.focus()]);
    // The same Case ID may appear in another Task while the old log request is still pending.
    secondTask.testcases=[cases[0]];
    await page.locator('#execution-task-select').selectOption('second');
    await page.locator('[data-execution-task-id=second] [data-execution-case=root]').focus();
    const log=page.locator('.execution-log-pane .step-heading h3 span:last-child');
    await page.waitForFunction(()=>document.querySelector('.step-heading h3 span:last-child')?.textContent==='Operation /api/tasks/second/testcases/root/logs');
    releaseOldLog();
    const settings=page.locator('.execution-task-header').getByRole('button',{name:'Settings'});
    await reportButton.click();
    const frame=page.frameLocator('.report-preview-frame');
    await frame.getByText('Report /api/tasks/second/testcases/root/report-preview',{exact:true}).waitFor();
    await page.locator('[data-preview-close]').click();
    assert.equal(await log.innerText(),'Operation /api/tasks/second/testcases/root/logs');
    assert.deepEqual(changes,[]);
    await page.locator('#execution-task-select').selectOption('task');
    await page.locator('[data-execution-task-id=task] [data-execution-case=root]').waitFor();
    await rootRow.focus();
    const title=page.locator('[data-execution-log-case]');
    assert.equal(await title.textContent(),cases[0].tc_name);
    assert.equal(await title.locator('*').count(),0,'Case ID and name share one plain-text heading');
    const rows = () => table.locator('tbody tr').evaluateAll(items=>items.map(row=>row.dataset.executionCase??'folder:'+row.dataset.executionFolder));
    assert.deepEqual(await rows(),['folder:','root','folder:folder','first','folder:nested','leaf']);
    assert.equal(await table.locator('thead,[draggable=true]').count(),0);
    assert.equal(await page.locator('[data-action=execution-select-all],[data-action=execution-run-one]').count(),0);
    const header = page.locator('.execution-task-header');
    const positions = await header.locator('.plan-current>span,select,[data-action=execution-pin],[popovertarget]').evaluateAll(
      items=>items.map(item=>item.getBoundingClientRect().left));
    assert.ok(positions[0]<positions[1] && positions[1]<positions[2] && positions[2]<positions[3]);
    const heading=header.locator('.plan-current>span');
    assert.equal(await heading.textContent(),'Execution');
    assert.deepEqual(await heading.evaluate(el=>{
      const css=getComputedStyle(el);
      return [css.color,css.borderRightWidth];
    }),['rgb(16, 42, 67)','1px']);
    const strip=page.locator('.execution-results[aria-current=true]');
    assert.equal(await strip.locator('.execution-duration svg').count(),1);
    assert.deepEqual(await table.locator('.execution-folder-name svg').first().evaluate(el=>{
      const css=getComputedStyle(el);
      return [css.stroke,css.fill];
    }),['rgb(88, 118, 145)','none']);
    assert.equal(await header.locator('select').evaluate(el=>getComputedStyle(el).fontSize),'15px');
    for(const [selector,weight] of [['optgroup','600'],['option','500']]){
      assert.deepEqual(await header.locator(selector).first().evaluate(el=>{
        const css=getComputedStyle(el);
        return [css.fontSize,css.fontWeight];
      }),['14px',weight]);
    }
    const caseFilter=page.locator('#execution-filter');
    assert.equal(await caseFilter.evaluate(el=>getComputedStyle(el).textAlign),'left');
    const white='rgb(255, 255, 255)';
    assert.equal(await caseFilter.evaluate(el=>getComputedStyle(el).backgroundColor),white);
    assert.equal(await page.getByRole('group',{name:'Task Results'}).count(),1);
    assert.deepEqual(await strip.locator('.monitor-count').evaluateAll(items=>items.map(el=>el.title.split(' · ')[0])),
      ['PASS','C-PASS','FAIL','Block','NR']);
    assert.ok(await strip.locator('.monitor-count,.monitor-count b').evaluateAll(items=>items.every(el=>{
      const style=getComputedStyle(el);
      return style.backgroundColor==='rgba(0, 0, 0, 0)' && style.textDecorationLine==='none';
    })));
    if(await page.evaluate(()=>CSS.supports('appearance:base-select'))){
      await caseFilter.click();
      const offsets=await caseFilter.locator('option').evaluateAll(options=>options.map(option=>{
        const text=document.createRange();
        text.selectNodeContents(option);
        return text.getBoundingClientRect().left-option.getBoundingClientRect().left;
      }));
      assert.deepEqual(offsets,[10,10,10]);
      await page.keyboard.press('Escape');
    }
    const actual=strip.locator('[data-execution-total]');
    const nr=table.locator('[data-execution-case=first] [data-action=execution-annotation]');
    assert.match(await nr.getAttribute('aria-label'),/^Result Annotation: NR · /);
    assert.ok(await nr.locator('svg').isVisible());
    assert.equal(await nr.locator('svg path').getAttribute('d'),'M6 12h12');
    assert.equal(await actual.innerText(),'00:01:30');
    assert.equal(await header.getByText(/estimate/i).count(),0);
    assert.equal(await table.locator('[data-execution-case=root] [data-execution-time]').innerText(),'00:01:30');
    assert.equal(await table.locator('[data-execution-case=first] [data-execution-time]').innerText(),'--:--:--');
    const headerBox=await strip.boundingBox();
    const toolbarBox=await page.locator('.execution-toolbar').boundingBox();
    assert.ok(Math.abs(toolbarBox.y-headerBox.y-headerBox.height)<1,'Toolbar directly follows the monitor');
    const originalViewport=page.viewportSize();
    for(const width of [668,1024,1110,1440,1920]){
      await page.setViewportSize({...originalViewport,width});
      const [controls,logHeader,cases,logBody]=await Promise.all(
        ['.execution-toolbar','.execution-log-pane header','.execution-case-scroll','.execution-log-body'].map(selector=>page.locator(selector).boundingBox()));
      assert.ok(Math.abs(controls.y-logHeader.y)<=1,'Test log header aligns with the toolbar');
      assert.equal(controls.y+controls.height,cases.y);
      assert.equal(logHeader.y+logHeader.height,logBody.y);
      const totals=await strip.boundingBox();
      assert.equal(totals.height,32);
      const summary=await page.locator('.execution-log-summary').boundingBox();
      assert.equal(cases.y,summary.y);
      assert.deepEqual(await title.evaluate(el=>{
        const style=getComputedStyle(el);
        return [style.fontSize,style.lineHeight,style.fontWeight];
      }),['17px','24px','600']);
      const styles=await page.locator('.execution-results,.execution-log-pane header,.execution-log-title,.execution-log-summary').evaluateAll(
        items=>items.map(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).borderBottomWidth]));
      assert.deepEqual(styles,[
        ['rgb(228, 240, 249)','1px'],['rgb(255, 255, 255)','0px'],
        ['rgba(0, 0, 0, 0)','1px'],['rgba(0, 0, 0, 0)','0px']
      ]);
      assert.ok(await title.evaluate(el=>el.scrollWidth<=el.clientWidth));
      const params=await page.locator('.execution-log-title .case-parameters').boundingBox();
      const download=await page.locator('[data-open-test-log]').boundingBox();
      assert.ok(params.y+params.height<=summary.y && download.y>=summary.y);
      assert.equal(params.x+params.width,download.x+download.width);
      const report=await reportButton.boundingBox();
      assert.ok(report.x+report.width<download.x && report.y===download.y);
      assert.ok(totals.y>=(await settings.boundingBox()).y+30 && totals.y+totals.height<=cases.y);
      assert.equal(await page.locator('.execution-results .tbd b').innerText(),'3');
      // Four digits must fit each judgement even while running.
      {
        const layout=await strip.evaluate(el=>{
          const probe=el.cloneNode(true);
          probe.style.cssText='position:absolute;visibility:hidden;width:'+el.getBoundingClientRect().width+'px';
          el.parentElement.append(probe);
          try {
            const group=probe.querySelector('.execution-result-counts');
            probe.querySelector('.monitor-state').textContent='Running';
            const digits=[...group.querySelectorAll('b')];
            const widths=digits.map(b=>b.getBoundingClientRect().width);
            digits.forEach(b=>b.textContent='8888');
            return {
              stable:digits.every((b,i)=>b.getBoundingClientRect().width===widths[i] && b.scrollWidth<=b.clientWidth),
              rows:new Set(digits.map(b=>b.getBoundingClientRect().top)).size,
              fits:probe.scrollWidth<=probe.clientWidth
            };
          } finally { probe.remove(); }
        });
        assert.ok(layout.stable && layout.rows===1,'Four digits on one line at '+width+'px');
        assert.ok(layout.fits,'All counts fit at '+width+'px');
      }
      const runBox=await page.locator('[data-action=run]').boundingBox();
      const settingsBox=await settings.boundingBox();
      assert.ok(settingsBox.x>runBox.x && settingsBox.y+settingsBox.height<=totals.y);
      assert.equal(await page.locator('.execution-log-pane').evaluate(el=>getComputedStyle(el).borderLeftWidth),'1px');
      assert.ok(controls.x+controls.width<=logHeader.x && controls.y+controls.height<=cases.y+1);
      for(const b of await page.locator('.execution-toolbar').getByRole('button').all()){
        const box=await b.boundingBox();
        assert.ok(box && box.x>=controls.x-1 && box.x+box.width<=controls.x+controls.width+1,
          'Toolbar button fits the case list at '+width+'px');
      }
      await settings.click();
      const popup=await page.locator('#execution-settings-menu').boundingBox();
      const trigger=await settings.boundingBox();
      assert.ok(popup && Math.abs(popup.x+popup.width-trigger.x-trigger.width)<2 && Math.abs(popup.y-trigger.y-trigger.height)<6,
        JSON.stringify({width,trigger,popup}));
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize(originalViewport);
    const selected = async (action) => {
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/selection')),action()]);
    };
    const folder = table.locator('[data-execution-folder=folder]');
    await page.mouse.move(0,0);
    const folderBackground=row=>row.locator('td').first().evaluate(td=>getComputedStyle(td).backgroundColor);
    assert.equal(await folderBackground(table.locator('[data-execution-folder=""]')),await folderBackground(folder));
    const rootBox=table.locator('[data-execution-folder=""] input');
    const count=table.locator('.repository-folder-count');
    assert.equal(await count.innerText(),'(3)');
    await selected(()=>folder.locator('[data-execution-select]').check());
    assert.ok(await rootBox.evaluate(el=>el.indeterminate));
    const beforeCollapse=changes.length;
    await folder.locator('button').click();
    assert.equal(changes.length,beforeCollapse);
    assert.deepEqual(await rows(),['folder:','root','folder:folder']);
    assert.deepEqual(changes.at(-1),{first:true,leaf:true});
    assert.equal(await page.locator('[data-action=run] .execution-run-count').innerText(),'2');
    assert.equal(await actual.innerText(),'00:01:30');
    await page.reload();
    await folder.waitFor();
    assert.ok(await rootBox.evaluate(el=>el.indeterminate));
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
    await selected(()=>rootCase.locator('input').check());
    assert.ok(await rootBox.isChecked());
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
      assert.equal(cells[0].background,'rgb(198, 225, 245)');
      assert.ok(cells.every(c=>c.background===cells[0].background));
      assert.equal(cells[0].shadow,'none');
      assert.equal(cells[0].leftBorder,'0px');
    }
    await rootCase.press('Enter');
    assert.equal(await rootCase.getAttribute('aria-selected'),'true');
    await selected(()=>rootCase.locator('input').uncheck());
    await selected(()=>table.locator('[data-execution-case=first] input').uncheck());
    assert.deepEqual(changes.at(-1),{first:false});
    assert.ok(await folder.locator('input').evaluate(el=>el.indeterminate));
    assert.equal(await table.locator('[data-action=execution-log],[data-action=execution-report-preview]').count(),0);
    await page.locator('#execution-filter').selectOption('operator');
    await table.getByText('No matching Test Cases.').waitFor();
    assert.ok(await rootBox.isDisabled());
    assert.equal(await rootBox.getAttribute('aria-checked'),'false');
    assert.equal(await count.innerText(),'(3)');
    await page.locator('#execution-filter').selectOption('all');
    assert.ok(await rootBox.evaluate(el=>el.indeterminate));
    plan.tree_order['']=['folder:folder','root'];
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(()=>document.querySelector('.execution-case-row')?.dataset.executionCase==='first');
    // Exercise all four glyphs on both pages using the actual rendered SVG and CSS.
    cases.forEach((c,i)=>{c.automation=['automatic','semi_automatic','manual','unclassified'][i];});
    const judgements = [
      ['Passed','PASS','rgb(255, 255, 255)','rgb(0, 120, 69)'],
      ['Failed','FAIL','rgb(255, 240, 241)','rgb(206, 27, 50)'],
      ['C-PASS','C-PASS','rgb(239, 247, 255)','rgb(0, 100, 200)'],
      ['Block','Block','rgb(240, 244, 248)','rgb(68, 86, 106)']
    ];
    cases.forEach((c,i)=>{c.status=judgements[i][0];});
    cases[0].base_name=cases[0].tc_name+' with_under_scores';
    cases[0].case_note='LAN_1 & <test>';
    cases[0].tc_name=cases[0].base_name+'_'+cases[0].case_note;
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
        assert.ok((await button.getAttribute('aria-label')).startsWith('Result Annotation: '+judgements[i][1]+' · '));
        assert.equal(await button.getAttribute('title'),await button.getAttribute('aria-label'));
        const style=await button.evaluate(el=>{
          const row=el.closest('tr');
          return {background:getComputedStyle(row.cells[0]).backgroundColor,color:getComputedStyle(el).color,
            current:row.getAttribute('aria-current')==='true',width:el.querySelector('svg').getBoundingClientRect().width};
        });
        assert.equal(style.background,style.current?'rgb(198, 225, 245)':judgements[i][2]);
        assert.equal(style.color,judgements[i][3]);
        assert.equal(style.width,17);
        await button.hover();
        assert.deepEqual(await button.evaluate(el=>[
          getComputedStyle(el).backgroundColor,getComputedStyle(el.querySelector('svg')).color
        ]),[style.color,white]);
        await page.mouse.move(0,0);
      }
    }
    const longRow=table.locator('[data-execution-case=root]');
    assert.equal(await longRow.locator('.execution-suffix').textContent(),' - '+cases[0].case_note);
    assert.equal(await longRow.locator('.plan-case-caption').getAttribute('title'),cases[0].base_name+' - '+cases[0].case_note);
    assert.equal(await table.locator('.execution-suffix').count(),1);
    assert.deepEqual(await longRow.evaluate(row=>{
      const title=row.querySelector('.execution-title'),suffix=row.querySelector('.execution-suffix');
      return [row.offsetHeight,title.scrollWidth>title.clientWidth,getComputedStyle(suffix).fontSize,
        row.cells[1].offsetWidth,getComputedStyle(row.cells[1]).fontSize,row.cells[2].offsetWidth];
    }),[26,true,'10px',60,'11px',38]);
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
    const planIcons=await iconStyles('data-plan-case');
    assert.deepEqual(planIcons,executionIcons);
    const planOffsets=await treeOffsets('plan');
    for(const key of Object.keys(planOffsets))assert.deepEqual(executionOffsets[key],planOffsets[key].map(x=>x+17));
    assert.equal(executionStyles[0],'rgb(198, 225, 245)');
    assert.deepEqual(executionStyles,await rowStyles('plan'));
    for(const glyph of executionIcons){
      assert.equal(glyph.width,'15px');
      assert.equal(glyph.height,'15px');
      assert.equal(glyph.color,'rgb(88, 118, 145)');
      assert.equal(glyph.fill,glyph.color);
    }
  } finally {
    await browser.close();
  }
});
