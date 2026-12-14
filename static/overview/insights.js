
// Summary and repository analytics share the overview's authorized counts and refresh cycle.
function deskOverview(root, id, mode, panel, alive, revoke) {
  const dest = suffix => consolePageAddress(suffix,id);
  const route = key => dest('overview/'+key+'?layout=board');
  const stats = element('div','','desk-stats'), values = new Map();
  const reports = mode === 'reports';
  const add = (key, label, icon, hint, url) => {
    const cell = deskAnchor(url,label,icon,'desk-stat');
    const value = element('strong','—');
    values.set(key,value);
    cell.append(value,element('small',hint)); stats.append(cell);
  };
  if (reports) {
    add('issues','Issue','messages','查看 Issue 进展',dest('overview/issues'));
    add('prs','Pull Request','webhook','查看 PR 进展',dest('overview/prs'));
    add('review','需人工处理','users','查看待处理 PR',dest('overview/prs.needs_attention'));
    add('attention','待处理任务','inbox','查看待处理清单',dest('inbox'));
  } else {
    add('score','仓库健康度','pulse','查看六维评估',dest('overview'));
    stats.firstChild.addEventListener('click',event=>{
      event.preventDefault(); root.querySelector('.overview-radar-wrap')?.closest('.overview-card')?.scrollIntoView({block:'start'});
    });
    add('active','进行中任务','board','查看正在执行的任务',route('active'));
    add('attention','待处理任务','inbox','失败、暂停及等待',dest('inbox'));
    add('roles','启用角色','users','查看角色负载',dest('overview/roles'));
  }
  const set = (key,value) => {
    const node = values.get(key);
    if (node) node.textContent = String(value ?? '—');
  };
  const area = element('section','','desk-overview'), sections = new Map();
  area.append(stats);
  const queue = element('section','','desk-panel');
  if (!reports) area.append(queue);
  const analyses = element('div','','desk-analyses');
  if (reports) {
    const tabs = element('nav','','desk-report-tabs');
    for (const [key,label] of [['main','仓库概况'],['extensions','专项报告']]) {
      const link = deskAnchor(dest('overview?view=reports'+(key==='main'?'':'&panel=extensions')),label);
      if (key === panel) link.setAttribute('aria-current','page');
      tabs.append(link);
    }
    area.prepend(tabs);
    if (panel !== 'extensions') {
      for (const [key,label] of [['issues','Issue 进展'],['prs','PR 进展']]) {
        const card = element('section','','desk-panel');
        card.append(element('h2',label),note('正在读取…'));
        sections.set(key,card); analyses.append(card);
      }
      area.append(analyses,queue);
    } else area.append(deskExtensionReports(id,alive,revoke));
  }
  root.querySelector('.workbench-top').after(area);
  function objects(key, counts) {
    set(key,counts?.all);
    if (key==='prs') set('review', counts?.needs_attention);
    const card = sections.get(key);
    if (!card || !counts) return;
    const total = counts.all || 0;
    const groups = key === 'issues' ? workspaceIssueGroups : workspacePrGroups;
    const fields = groups.slice(1).map(([state,label]) => {
      const link = deskAnchor(dest('overview/'+key+'.'+state),label,null,'desk-dist');
      const value = counts[state] || 0;
      const meter = document.createElement('progress');
      meter.max = Math.max(total,1); meter.value = value;
      meter.setAttribute('aria-label',label);
      link.append(meter,element('b',String(value))); return link;
    });
    card.replaceChildren(card.firstElementChild,...fields,note('根据当前项目已接收的事件和任务统计'));
  }
  let request = 0;
  async function pending(count) {
    if (!queue.isConnected) return;
    const seq = ++request;
    const head = element('div','','heading');
    head.append(element('h2','需要你处理'),deskAnchor(dest('inbox'),`查看全部 ${count} 项 →`));
    if (!count) { queue.replaceChildren(head,note('没有需要处理的任务')); return; }
    try {
      const {tasks} = await api('/api/tasks?'+new URLSearchParams({repository_id:id,group:'attention',limit:'4',summary:'1',flow:'1'}));
      if (!alive() || seq !== request) return;
      queue.replaceChildren(head,...tasks.map(task=>{
        const item = element('div','','desk-pending');
        const btn = button(task.summary || objectLabel(task),()=>openTask(task.id).catch(error),'btn-text');
        const detail = button(task.status==='waiting_permission'?'检查权限':task.status==='failed'?'查看失败原因':'查看详情',()=>openTask(task.id).catch(error),'quiet');
        item.append(taskState(task),element('code',shortId(task.id)),btn,element('small',task.role_flow?.active_role || ''),detail);
        return item;
      }));
    } catch (err) {
      if (alive() && seq === request && !revoke(err)) queue.replaceChildren(head,note(readErrorText(err)));
    }
  }
  return {set, objects, tasks(summary) {
    set('active',summary.active); set('attention',summary.attention);
    return pending(summary.attention);
  }};
}

function deskExtensionReports(id, alive, revoke) {
  const root = element('section','','desk-panel desk-reports');
  const base = `/api/repositories/${encodeURIComponent(id)}/board/extensions`;
  let loadId = 0;
  const draw = async () => {
    const seq = ++loadId;
    root.replaceChildren(note('正在读取专项报告…'));
    try {
      const data = await api(base);
      if (!alive() || seq !== loadId) return;
      const head = element('div','','heading');
      head.append(element('h2','专项报告'),button('刷新',draw,'quiet'));
      if (data.can_configure) head.append(deskAnchor(consolePageAddress('members?tab=board',id),'管理采集与发布','gear'));
      root.replaceChildren(head);
      if (!data.extensions.length) {
        root.append(consoleState('当前仓库尚未接入专项报告','在公开看板设置中添加报告采集任务并发布。这里将展示当前仓库的构建历史、耗时与产物。'));
      }
      for (const ext of data.extensions) {
        const row = element('details','','desk-run');
        const summary = element('summary','');
        summary.append(element('strong',ext.title),boardExtensionStatusBadge(ext.last_status),
          element('span',ext.last_collected_at ? timestamp(new Date(ext.last_collected_at).toISOString()) : '尚未发布','muted'));
        row.append(summary);
        const records = element('div',''); row.append(records);
        row.addEventListener('toggle',async()=>{
          if (!row.open || records.childElementCount) return;
          const url = base+'/'+encodeURIComponent(ext.slug)+'/runs';
          records.append(note('正在读取运行记录…'));
          try {
            const {runs} = await api(url+'?limit=25');
            if (!alive() || !row.isConnected) return;
            records.replaceChildren(note(runs.length?'最近运行 · 构建耗时':'尚无运行记录'));
            const peak = Math.max(1,...runs.map(r=>Number(r.duration_ms)||0));
            for (const run of runs) {
              const item = element('details','','desk-run-item');
              const label = element('summary','','desk-dist');
              const meter = document.createElement('progress'); meter.max=peak; meter.value=run.duration_ms || 0;
              label.append(boardExtensionStatusBadge(run.status),meter,element('span',boardExtensionFormatDuration(run.duration_ms)));
              item.append(label);
              item.addEventListener('toggle',async()=>{
                if (!item.open || item.children.length>1) return;
                const body = note('正在读取产物与日志…'); item.append(body);
                try {
                  const result = await api(url+'/'+encodeURIComponent(run.id));
                  if (alive() && item.isConnected) body.replaceWith(renderBoardRunResultPanel(result.run));
                } catch(err) { if (alive() && !revoke(err)) body.textContent=readErrorText(err); }
              });
              records.append(item);
            }
          } catch(err) {
            if (alive() && !revoke(err)) records.replaceChildren(note(readErrorText(err)),button('重新加载',draw,'quiet'));
          }
        });
        root.append(row);
      }
    } catch(err) {
      if (alive() && !revoke(err)) root.replaceChildren(note(readErrorText(err)),button('重新加载',draw,'quiet'));
    }
  };
  queueMicrotask(()=>{if(alive()) void draw();});
  return root;
}
