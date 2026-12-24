'use strict';

// All labels and evidence come from the selected execution, never today's Plan.
window.ExecutionPreview = (() => {
  const judgement = window.BmcJudgement;
  const node = (tag, cls, value) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (value != null) el.textContent = value;
    return el;
  };
  const valueOf = value => typeof value === 'string' ? value : JSON.stringify(value,null,2);
  function field(list, label, value) {
    if (value !== undefined && value !== '') list.append(node('dt','',label),node('dd','',valueOf(value)));
  }
  function button(label, text) {
    const b = node('button','',text);
    b.type = 'button';
    b.setAttribute('aria-label',label);
    return b;
  }

  function evidence(box, model, ids) {
    for (const id of ids || []) {
      const event = model.events[model.evidence[id]];
      if (!event || event.start == null) {
        box.append(node('p','help',id));
        continue;
      }
      const details = node('details','preview-evidence');
      details.append(node('summary','','HTTP evidence #'+id));
      details.ontoggle = () => {
        if (!details.open || details.childElementCount>1) return;
        details.append(node('pre','',model.raw.slice(event.start,event.end)));
      };
      box.append(details);
    }
  }

  function showFailures(box, model, step, checkpoint) {
    const key = checkpoint.label ? step.step+checkpoint.label : JSON.stringify([step.step,checkpoint.key]);
    const cp = model.structured.byLabel[key];
    if (!cp || cp.key !== checkpoint.key) throw Error('Checkpoint unavailable');
    const failed = cp.rows.filter(o=>o.judgement==='FAIL');
    if (!failed.length) {
      box.textContent = checkpoint.reason || 'No failure observations were recorded. See Test Log for available evidence.';
      return;
    }
    function show(index) {
      const o = failed[index];
      const bar = node('div','failure-pager');
      bar.append(node('strong','',o.observation_id || 'Failure'),node('span','',(index+1)+' / '+failed.length+' failures'));
      for (const [direction,label,glyph] of [[-1,'Previous failure','‹'],[1,'Next failure','›']]) {
        const b = button(label,glyph);
        b.disabled = index+direction<0 || index+direction>=failed.length;
        b.onclick = () => {
          show(index+direction);
          const controls = box.querySelectorAll('.failure-pager button');
          (Array.from(controls).find(x=>!x.disabled&&x.textContent===glyph)||box.querySelector('button:enabled'))?.focus({preventScroll:true});
        };
        bar.append(b);
      }
      const fields = node('dl','');
      field(fields,'Reason',o.reason || cp.reason);
      field(fields,'Target',o.target_id);
      field(fields,'Expected',Object.hasOwn(o,'expected') ? o.expected : cp.expected);
      field(fields,'Actual',o.actual);
      field(fields,'Note',o.note);
      box.replaceChildren(bar,fields);
      evidence(box,model,o.evidence_ids);
    }
    show(0);
  }

  // Only a user opening a failure or operation needs the full, run-bound snapshot.
  let nextDetail = 0;
  function disclosure(control, parent, label, load, draw) {
    const box = node('div','preview-details');
    box.id = 'preview-detail-'+(++nextDetail);
    const operation = control.hasAttribute('data-outcome');
    if (operation) {
      box.popover='auto';
      box.addEventListener('toggle',()=>control.setAttribute('aria-expanded',String(box.matches(':popover-open'))));
    } else box.hidden = true;
    parent.after(box);
    control.setAttribute('aria-controls',box.id);
    control.setAttribute('aria-expanded','false');
    control.setAttribute('aria-label',label);
    control.title=label;
    control.onclick = async () => {
      if (operation) {
        box.togglePopover();
        if (!box.matches(':popover-open')) return;
      } else {
        box.hidden = !box.hidden;
        control.setAttribute('aria-expanded',String(!box.hidden));
        if (box.hidden) return;
      }
      if (box.childElementCount) return;
      box.textContent = 'Loading details…';
      try {
        const model = await load();
        if (!box.isConnected) return;
        box.replaceChildren();
        draw(box,model);
      } catch (error) {
        if (error.name==='AbortError') return;
        box.textContent = error.status===409 ? 'Execution changed. Reopen the current preview.' :
          'Details unavailable. Close and reopen to retry.';
      }
    };
  }

  function render(panel, snapshot, load) {
    const fragment = document.createDocumentFragment();
    const known = snapshot.version===1 && snapshot.view==='preview';
    const steps = known && Array.isArray(snapshot.steps) ? snapshot.steps : [];
    const manual = snapshot.manual_override;
    if (manual) {
      const original = judgement.lookup(snapshot.execution_status)?.label || snapshot.execution_status;
      fragment.append(node('p','preview-notice',[
        'Manual judgement',manual.reason,original && 'Original execution · '+original
      ].filter(Boolean).join(' · ')));
    }
    if (!steps.length) {
      const empty = snapshot.phase==='Empty' ? 'No execution record.' :
        snapshot.phase!=='Saved' ? 'Waiting for recorded steps…' :
        'No structured steps available.';
      fragment.append(node('p','help',empty+(snapshot.has_log ? ' Open Test Log for the recorded events.' : '')));
    }
    for (const step of steps) {
      if (!Number.isInteger(step?.step)) continue;
      const section = node('section','preview-step');
      section.dataset.step = step.step;
      const head = node('div','step-heading');
      const title = node('h3','');
      title.append(node('span','step-number','Step '+step.step),node('span','',step.action));
      head.append(title);
      section.append(head);
      const outcome = step.outcome?.outcome;
      if (outcome) {
        const control = button('','');
        control.className = 'step-operation';
        control.dataset.outcome = outcome;
        const stateIcon = node('span','operation-symbol',outcome==='Success'?'✓':'×');
        stateIcon.setAttribute('aria-hidden','true');
        control.append(stateIcon,outcome);
        head.append(control);
        disclosure(control,head,'Step '+step.step+' · '+outcome+' · Operation details',load,(box,model)=>{
          const record = model.steps.find(item=>item.step===step.step);
          if (!record?.outcome) throw Error('Outcome unavailable');
          const fields = node('dl','');
          field(fields,'Step status',record.status);
          field(fields,'Actual',record.outcome.actual);
          field(fields,'Reason',record.outcome.reason);
          field(fields,'Note',record.outcome.note);
          const close = button('Close operation details','×');
          close.onclick=()=>box.hidePopover();
          const bar=node('div','failure-pager');
          bar.append(node('strong','','Step '+step.step+' · Operation details'),close);
          box.append(bar,fields);
          evidence(box,model,record.outcome.evidence_ids);
        });
      } else {
        head.append(node('span','step-state',step.status||'—'));
      }
      const branch = node('div','step-branch');
      section.append(branch);
      const reason = step.outcome?.reason || step.reason;
      if (reason) branch.append(node('p','preview-notice',reason));
      for (const cp of Array.isArray(step.checkpoints) ? step.checkpoints : []) {
        if (!cp || typeof cp.key!=='string') continue;
        const line = node('div','step-check');
        line.dataset.checkpoint = cp.key;
        const name = 'Checkpoint '+(cp.label||cp.key);
        const description = typeof cp.expected==='string' ? cp.expected : valueOf(cp.expected);
        const expected = node('span','check-expected',description?.split(/\r?\n/)[0]||cp.key);
        if (description) expected.title = description;
        line.append(node('span','check-label',name),expected);
        branch.append(line);
        const failed = cp.judgement==='FAIL';
        const result = node(failed?'button':'span','check-state');
        if (cp.judgement) judgement.paint(result,cp.judgement);
        else result.textContent = cp.status==='Skipped'?'SKIP':cp.status||'—';
        line.append(result);
        if (failed) {
          line.dataset.bmcVerdict='FAIL';
          result.type='button';
          disclosure(result,line,'Step '+step.step+' · '+name+' · FAIL · Failure details',load,
            (box,model)=>showFailures(box,model,step,cp));
        } else if (cp.note || (cp.reason && cp.reason!==reason)) {
          branch.append(node('p','preview-notice',cp.note || cp.reason));
        }
      }
      fragment.append(section);
    }
    panel.replaceChildren(fragment);
  }
  return {render};
})();
