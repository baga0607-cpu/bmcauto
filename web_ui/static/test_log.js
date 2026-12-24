'use strict';

// Pin this window to one selection. Export always uses the snapshot on screen.
(async () => {
  const query = new URLSearchParams(location.hash.slice(1));
  const task = query.get('task'),
    id = query.get('case');
  const request = new AbortController();
  window.addEventListener('pagehide', () => request.abort(), {
    once: true
  });
  const status = document.querySelector('[role=status]');
  if (!task || !id) {
    status.textContent = 'Open Test Log from Execution.';
    return;
  }
  try {
    const options = new URLSearchParams({
      structured: '1'
    });
    if (query.has('run')) options.set('if_run', query.get('run'));
    const url = '/api/tasks/' + encodeURIComponent(task) + '/testcases/' + encodeURIComponent(id) + '/logs?' + options;
    const response = await fetch(url, {
      cache: 'no-store',
      signal: request.signal
    });
    if (!response.ok && response.status !== 409) throw Error('Could not load Test Log');
    const snapshot = response.ok ? await response.json() : null;
    if (!snapshot || snapshot.task_id !== task || snapshot.id !== id || query.has('run') && snapshot.run_id !== query.get('run') || query.has('saved') && (snapshot.phase !== 'Saved' || snapshot.executed_at !== query.get('saved'))) {
      status.textContent = 'The selected execution has changed. Reopen Test Log from Execution.';
      return;
    }
    const model = LogProjection.project(snapshot, {
      task_id: task,
      id
    });
    ExecutionLogHtml.mount(model);
  } catch (error) {
    if (request.signal.aborted) return;
    document.body.replaceChildren(status);
    status.textContent = 'Could not open Test Log.';
    const retry = document.createElement('button');
    retry.textContent = 'Retry';
    retry.onclick = () => location.reload();
    document.body.append(retry);
  }
})();
