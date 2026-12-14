
// Both card and list views use the same authorized result set, query, paging and task URLs.
const deskGroups = [
  ['queued','排队中','Queued'], ['active','进行中','In progress'],
  ['attention','待处理','Attention'], ['completed','已完成','Completed'], ['other','其他状态','Other']
];
function deskGroup(status) {
  if (Object.hasOwn(consoleAttention, status)) return 'attention';
  if (status === 'queued') return 'queued';
  if (['running','preparing','implementing','validating','publishing','result_ready'].includes(status)) return 'active';
  if (['succeeded','pr_opened','completed'].includes(status)) return 'completed';
  return 'other';
}
function deskBoardAddress(id, params, group = 'all', offset = 0) {
  const q = new URLSearchParams(params);
  q.set('layout', 'board');
  const page = group === 'all' && !offset ? 'tasks' : group + (offset ? '.' + offset : '');
  return `#/projects/${id}/overview/${page}?${q}`;
}
function deskCard(row, selected) {
  const title = row.summary || objectLabel(row) || row.id;
  const card = button('', () => openTask(row.id).catch(error), 'quiet desk-card');
  card.dataset.attentionTask = row.id;
  card.dataset.taskId = row.id;
  card.setAttribute('aria-label', title);
  if (selected === row.id) card.setAttribute('aria-current','true');
  const meta = element('span','','desk-card-meta');
  const priority = element('span',row.priority || 'P2','desk-priority');
  priority.dataset.priority = row.priority || 'P2';
  const code = element('span', shortId(row.id)); code.title = row.id;
  meta.append(code, priority);
  const body = element('strong',title);
  const tags = element('span','','desk-tags');
  const ext = row.external || {};
  if (ext.issue) tags.append(element('span','Issue #'+ext.issue.number));
  if (ext.pull_request) tags.append(element('span','PR #'+ext.pull_request.number));
  if (!tags.childElementCount && row.object_number) tags.append(element('span', (typeof isPrTask === 'function' && isPrTask(row) ? 'PR #' : 'Issue #')+row.object_number));
  if (ext.actions?.failed) tags.append(element('span','CI × '+ext.actions.failed,'desk-fail'));
  if (!tags.childElementCount) tags.append(element('span', row.kind === 'task.request' ? deskText('项目任务','Project task') : modeLabels[row.kind] || row.kind || 'Task'));
  const nodes = (row.role_flow?.stages || []).flatMap(stage => stage.nodes || []);
  const active = row.role_flow?.active_role || nodes.find(r => r.state === 'running')?.name || nodes.at(-1)?.name;
  const footer = element('span','','desk-card-foot');
  const avatar = element('b', active ? active[0].toUpperCase() : '', 'desk-avatar');
  if (!active) avatar.append(consoleIcon('bot'));
  footer.append(avatar,element('span',active || deskText('单步任务','Single step')),taskState(row));
  card.append(meta,body,tags,footer);
  if (row.updated_at) card.title = `${title} · ${timestamp(row.updated_at)}`;
  return card;
}
function drawDeskBoard(container, data, group, id, params, selected = null) {
  const oldX = container.scrollLeft;
  const oldY = new Map([...container.children].map(node => [node.dataset.group,node.scrollTop]));
  const fragment = document.createDocumentFragment();
  const remaining = data.tasks.filter(row => deskGroup(row.status) === 'other');
  for (const [key, cn, en] of deskGroups) {
    if (group !== 'all' && group !== key || key === 'other' && !remaining.length) continue;
    const tasks = group === key ? data.tasks : data.tasks.filter(row => deskGroup(row.status) === key);
    const lane = element('section','','desk-lane'); lane.dataset.group = key;
    const name = deskText(cn,en);
    const header = element('div','','desk-lane-title');
    const title = key === 'other' ? element('strong',name) : deskAnchor(deskBoardAddress(id,params,key),name);
    const count = key === 'completed' ? data.completed_count : data.summary[key];
    header.append(title, element('small',count > tasks.length ? `${tasks.length} / ${count}` : String(tasks.length)));
    lane.append(header, ...tasks.map(row => deskCard(row, selected)));
    if (!tasks.length && !count) lane.append(element('p',deskText('暂无任务','No tasks'),'desk-no-tasks'));
    if (group === 'all' && count > tasks.length) lane.append(deskAnchor(deskBoardAddress(id,params,key),deskText(`查看全部 ${count} 项`,`View all ${count}`),null,'desk-more'));
    fragment.append(lane);
  }
  container.replaceChildren(fragment);
  for (const node of container.children) node.scrollTop = oldY.get(node.dataset.group) || 0;
  const picked = container.querySelector('[aria-current=true]');
  if (picked && selected) {
    const lane = picked.closest('.desk-lane');
    container.scrollLeft = Math.max(0, lane.offsetLeft - container.offsetLeft - 24);
    lane.scrollTop = Math.max(0, picked.offsetTop - 60);
  } else container.scrollLeft = oldX;
}
function deskSavedViews(id, getUrl) {
  const key = `views:${id}`;
  const read = () => {
    try {
      const list = JSON.parse(deskPreference(key) || '[]');
      return list.filter(r => typeof r.name === 'string' && typeof r.url === 'string' && r.url.startsWith(`#/projects/${id}/overview/`));
    } catch { return []; }
  };
  return button(deskText('个人视图','Views'), () => {
    const modal = document.createElement('dialog'); modal.className = 'desk-picker';
    const list = element('div', '', 'desk-choices');
    const form = document.createElement('form'), name = document.createElement('input');
    name.required = true; name.maxLength = 48; name.placeholder = deskText('视图名称','View name');
    name.setAttribute('aria-label',name.placeholder);
    const save = element('button',deskText('保存当前视图','Save current view'));
    form.append(name, save);
    const draw = () => {
      const views = read();
      list.replaceChildren(...views.map((item,index) => {
        const line = element('div','','actions'), link = deskAnchor(item.url,item.name,'board');
        link.addEventListener('click', () => modal.close());
        line.append(link,button(deskText('移除','Remove'), () => {
          const latest = read(); latest.splice(index,1); deskPreference(key, JSON.stringify(latest)); draw();
        }, 'quiet'));
        return line;
      }));
    };
    form.addEventListener('submit',event => {
      event.preventDefault();
      const label = name.value.trim();
      if (!label) return;
      deskPreference(key, JSON.stringify([{ name: label, url: getUrl() },...read().filter(item => item.name !== label)].slice(0,30)));
      name.value = ''; draw();
    });
    const head = element('div','','heading');
    head.append(element('h2',deskText('个人视图','Views')),button(deskText('关闭','Close'),()=>modal.close(),'quiet'));
    modal.append(head,note(deskText('筛选条件与布局仅保存在当前账号的本机浏览器中。','Filters and layout are stored in this browser for your account.')),form,list);
    modal.addEventListener('close',()=>modal.remove(),{once:true});
    document.body.append(modal); draw(); modal.showModal();
  },'quiet desk-views');
}
function clearDeskDetail() {
  document.querySelector?.('.desk-expand')?.remove();
  $('desk-related')?.remove();
  $('desk-composer')?.remove();
  $('desk-task-tabs')?.remove();
  $('console-page')?.classList?.remove('desk-split','desk-expanded');
}
function syncDeskDetail(detail) {
  const task = detail.task, id = String(task.repository_id || ''), view = $('task-view'), host = $('console-page');
  if (!view || !host || !document.body.classList.contains('desk')) return;
  const origin = taskReturnOrigin?.actor === me ? taskReturnOrigin.address : '';
  const params = new URLSearchParams(origin.split('?')[1]);
  const split = id && projectRoute(origin)?.id === id && params.get('layout') === 'board';
  if (split && !$('desk-related')) {
    const section = element('section','','desk-related'); section.id = 'desk-related';
    const top = element('div','','heading');
    const back = deskAnchor(origin, t('nav.board'), 'board');
    top.append(back,element('small',task.full_name || '','muted'));
    const lanes = element('div','','desk-board');
    section.append(top,lanes); host.prepend(section); host.classList.add('desk-split');
    const expand = button(deskText('展开详情','Expand'),() => {
      const wide = host.classList.toggle('desk-expanded');
      expand.textContent = wide ? deskText('返回分栏','Split view') : deskText('展开详情','Expand');
    },'quiet desk-expand');
    view.querySelector('.desk-expand')?.remove();
    view.querySelector('.task-detail-backbar').append(expand);
  }
  const related = $('desk-related');
  if (related && related.dataset.version !== task.id + task.status) {
    const version = related.dataset.version = task.id + task.status;
    const parsed = parseWorkbenchRoute(projectRoute(origin)?.item);
    const group = parsed?.group || 'all';
    const q = new URLSearchParams({repository_id:id,summary:'1',flow:'1',limit:'10',offset:String(parsed?.offset || 0),group});
    if (params.has('q')) q.set('q', params.get('q'));
    if (params.has('trigger')) q.set('trigger',params.get('trigger'));
    const valid = () => related.isConnected && related.dataset.version === version && openTaskId === task.id && taskReturnOrigin?.actor === me;
    api('/api/tasks?'+q).then(data => {
      if (valid()) drawDeskBoard(related.lastElementChild,data,group,id,params,task.id);
    }).catch(err => { if (valid()) related.lastElementChild.replaceChildren(note(readErrorText(err))); });
  }
  if (!$('desk-task-tabs')) {
    const tabs = element('nav','','desk-task-tabs'); tabs.id='desk-task-tabs';
    const entries = [['task-summary-top','活动','Activity'],['task-layout','执行记录','Execution'],['task-archive-fold','任务属性','Properties']];
    for (const [slot,cn,en] of entries) {
      const go = button(deskText(cn,en), () => {
        const target = slot === 'task-summary-top' ? view.querySelector('.task-summary-card') : $(slot);
        if (slot === 'task-archive-fold') target.open = true;
        target.scrollIntoView({block:'start'});
        for (const item of tabs.children) item.setAttribute('aria-pressed',String(item === go));
      },'quiet');
      go.setAttribute('aria-pressed',String(slot === 'task-summary-top')); tabs.append(go);
    }
    view.querySelector('.task-detail-backbar').after(tabs);
  }
  const allowed = detail.can_manage === true && !terminalStates.includes(task.status) && task.status !== 'cancelled';
  if (!allowed) {
    $('desk-composer')?.remove();
    $('desk-jump')?.remove();
    return;
  }
  if ($('desk-composer')) return;
  const form = element('form','','desk-composer'); form.id = 'desk-composer';
  const input = document.createElement('textarea');
  input.rows = 2; input.required = true;
  input.placeholder = deskText('给 Agent 补充要求或调整下一步…','Send instructions to the agent…');
  input.setAttribute('aria-label',input.placeholder);
  const send = element('button',deskText('发送给 Agent','Send to agent'));
  const info = element('span',deskText('下一安全检查点送达 · Ctrl + Enter 发送','Delivered at the next checkpoint · Ctrl + Enter'),'muted');
  info.setAttribute('role','status');
  const actions = element('div','','actions'); actions.append(consoleIcon('bot'),info,send);
  form.append(input,actions);
  input.addEventListener('keydown',e=>{
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const instruction = input.value.trim();
    if (!instruction || send.disabled || openTaskId !== task.id || !form.isConnected) return;
    send.disabled = true; input.readOnly = true;
    info.textContent = deskText('正在写入指令…','Sending…');
    try {
      await api('/api/tasks/'+encodeURIComponent(task.id)+'/instructions','POST',{instruction});
      if (!form.isConnected || openTaskId !== task.id) return;
      input.value = '';
      info.textContent = deskText('指令已写入，等待执行角色读取。','Saved. Awaiting agent pickup.');
      await refreshTask();
    } catch(err) {
      if (form.isConnected) info.textContent = readErrorText(err);
    } finally { send.disabled = false; input.readOnly = false; }
  });
  const jump = button(deskText('给 Agent 留言','Message agent'), () => {
    form.scrollIntoView({block:'center'});
    input.focus({preventScroll:true});
  }, 'quiet');
  jump.id = 'desk-jump';
  $('desk-task-tabs').append(jump);
  view.append(form);
}
