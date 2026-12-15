
// The hash and the existing permission-filtered catalogs own navigation. The rail is a projection of them.
const deskText = (cn, en) => document.documentElement.lang === 'en' ? en : cn;
function deskAnchor(href, text, icon, className = '') {
  const a = element('a', '', className);
  a.href = href;
  if (icon) a.append(consoleIcon(icon));
  a.append(element('span', text));
  return a;
}
function deskModulePicker(title, path) {
  const dialog = document.createElement('dialog');
  dialog.className = 'desk-picker';
  dialog.setAttribute('aria-label', title);
  const top = element('div', '', 'heading');
  top.append(element('h2', `${title} · ${t('nav.switch_project')}`), button('×', () => dialog.close(), 'quiet'));
  const list = element('div', '', 'desk-choices');
  const input = document.createElement('input');
  input.type = 'search'; input.placeholder = t('nav.switch_project'); input.setAttribute('aria-label', input.placeholder);
  const draw = () => {
    const matches = repositories.filter(repo => repo.full_name.toLowerCase().includes(input.value.trim().toLowerCase()));
    list.replaceChildren(...matches.map(repo => deskAnchor(consolePageAddress(path, repo.id), repo.full_name, 'folder')));
    if (!matches.length) list.append(note(deskText('未找到可用项目', 'No available projects')), deskAnchor('#/projects', t('nav.projects'), 'home'));
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) list.querySelector('a')?.click(); });
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('a')) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.append(top, input, list); document.body.append(dialog); draw(); dialog.showModal(); input.focus();
}
function deskPreference(key, value) {
  try {
    const name = `lp:${me.id}:${key}`;
    if (value === undefined) return localStorage.getItem(name);
    localStorage.setItem(name, value);
  } catch { /* Storage can be disabled. */ }
}
// Keep the exact settings tab on each personal history entry, including after a reload.
let deskSettingsOrigin = null;
function deskAccountBack(platform, personal) {
  if (me.role !== 'super_admin' || (!platform && !personal)) {
    deskSettingsOrigin = null;
    return '';
  }
  if (platform) {
    deskSettingsOrigin = { user: me.id, hash: location.hash };
    return '';
  }
  const origin = history.state?.deskSettingsOrigin || deskSettingsOrigin;
  if (origin?.user !== me.id || !origin.hash.startsWith('#/settings/')) return '';
  deskSettingsOrigin = origin;
  if (!history.state?.deskSettingsOrigin) history.replaceState({ ...history.state, deskSettingsOrigin }, '');
  return origin.hash;
}
function deskAccountOpen(open) {
  const profile = $('desk-profile');
  if (!profile) return;
  profile.setAttribute('aria-expanded', String(open));
  $('desk-account-menu').hidden = !open;
}
function dismissDeskAccount(event) {
  if ($('desk-profile')?.getAttribute('aria-expanded') === 'true' && !event.target.closest('#console-sidebar-meta')) deskAccountOpen(false);
}
document.addEventListener('focusin', dismissDeskAccount);
document.addEventListener('click', dismissDeskAccount);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && $('desk-profile')?.getAttribute('aria-expanded') === 'true') {
    deskAccountOpen(false);
    $('desk-profile').focus();
  }
});
window.addEventListener('hashchange', () => deskAccountOpen(false));
function resetDesk() {
  deskSettingsOrigin = null;
  $('desk-settings-back')?.remove();
  deskSettingsPanel(false);
  document.querySelectorAll('.desk-picker[open]').forEach(dialog => dialog.close());
  document.body.classList.remove('desk', 'desk-folded', 'desk-menu-open');
  for (const id of ['desk-rail', 'desk-context', 'desk-bar', 'desk-extra', 'desk-directory', 'desk-switch', 'desk-mobile-switch']) $(id)?.remove();
  const secondary = $('console-secondary-nav');
  if (secondary && secondary.parentNode !== $('main-content')) $('console-section-region').after(secondary);
}
const deskSettingsWidth = matchMedia('(min-width:540px)');
deskSettingsWidth.addEventListener('change', () => { if (tab === 'settings' || personalPage()) syncConsoleShell(); });
// The workbench reuses the same permission-filtered category menu as the classic shell.
// Keep the workspace links directly below it, without a second copy of project navigation.
function deskCategoryIcons(category) {
  if (category) {
    for (const a of category.querySelectorAll('a')) {
      if (a.querySelector('svg')) continue;
      const href = a.getAttribute('href');
      const icons = { access:'webhook', github:'book', feishu:'message', models:'package', computers:'monitor', nodes:'pulse', projects:'users', operations:'gear' };
      a.prepend(consoleIcon(icons[href.split('/').pop()] || 'gear'));
    }
  }
}
function deskSettingsPanel(enabled, back) {
  const root = document.body, menu = $('console-secondary-nav'), brand = document.querySelector('#console-sidebar .console-sidebar-brand');
  root.classList.toggle('desk-settings', enabled);
  if (!enabled) {
    $('desk-settings-title')?.remove();
    $('desk-profile')?.remove();
    $('desk-account-links')?.remove();
    const popup = $('desk-account-menu');
    if (popup) popup.replaceWith(...popup.children);
    return;
  }
  let title = $('desk-settings-title');
  if (!title) {
    title = element('strong', '', 'desk-settings-title');
    title.id = 'desk-settings-title';
    brand.prepend(title);
  }
  title.textContent = t('nav.settings');
  if (!back) deskCategoryIcons(menu.querySelector('.project-nav'));
  let profile = $('desk-profile');
  if (!profile) {
    const meta = $('console-sidebar-meta');
    const popup = element('div');
    popup.id = 'desk-account-menu';
    popup.hidden = true;
    popup.addEventListener('click', event => {
      if (event.target.closest('a')) deskAccountOpen(false);
    });
    profile = button('', () => deskAccountOpen(popup.hidden), 'quiet desk-profile');
    profile.setAttribute('aria-controls', popup.id);
    profile.id = 'desk-profile';
    profile.setAttribute('aria-expanded', 'false');
    const shortcuts = element('div');
    shortcuts.id = 'desk-account-links';
    if ($('identity').parentElement === meta) popup.append($('identity'));
    popup.append(shortcuts, $('desk-switch'));
    meta.append(profile, popup);
  }
  const shortcuts = $('desk-account-links');
  const mode = document.documentElement.lang + ':' + consoleMedia.matches;
  if (shortcuts.dataset.mode !== mode) {
    shortcuts.dataset.mode = mode;
    // The native identity controls move to the header on small screens.
    shortcuts.replaceChildren(
      ...(consoleMedia.matches ? [deskAnchor('#/identity', t('nav.preferences'), 'user')] : []),
      deskAnchor('#/identity/feishu', t('nav.feishu'), 'message'),
      deskAnchor('#/identity/agent-tokens', t('nav.agent_tokens'), 'package'));
  }
  const name = userDisplayName(me);
  profile.replaceChildren(element('b', name.slice(0, 2).toUpperCase()), element('span', name), element('span', '›'));
}
function syncDesk(repo, project, platform, personal) {
  const root = document.body;
  const id = repo ? String(repo.id) : '';
  const item = project?.section === 'overview' ? parseWorkbenchRoute(project.item) : null;
  const part = project?.section || tab;
  const view = item?.view || '';
  const reports = view === 'summary' && projectQueryParams().get('view') === 'reports';
  const mobile = consoleMedia.matches;
  const mod = mobile && (part === 'inbox' || part === 'costs') ? part
    : reports || ['issues', 'prs'].includes(view) ? 'repo'
    : ['task', 'new-task', 'inbox'].includes(part) || view === 'tasks' ? 'tasks'
    : part === 'roles' || view === 'roles' ? 'roles'
    : part === 'management' ? 'assistant'
    : ['schedules', 'activity'].includes(part) ? 'auto'
    : platform || personal || part === 'costs' || (project && isProjectSettingsSection(part)) ? 'settings' : 'project';
  const labels = {
    inbox: t('nav.inbox'), costs: deskText('用量','Usage'),
    project: deskText('项目','Projects'), repo: deskText('仓库看板','Insights'), tasks: deskText('任务','Tasks'),
    roles: deskText('角色','Roles'), assistant: deskText('助手','Chat'), auto: deskText('自动化','Auto'), settings: deskText('设置','Settings')
  };
  const path = name => consolePageAddress(name, id || null);
  const classic = deskPreference('layout') === 'classic';
  const toggleLayout = () => {
    deskPreference('layout', classic ? 'workbench' : 'classic');
    syncConsoleShell();
    setAccountMenu(false);
    route().catch(error);
  };
  if (!$('desk-switch') || $('desk-switch').dataset.mode !== String(classic)) {
    $('desk-switch')?.remove();
    const toggle = button(classic ? deskText('使用新版工作台','Use workbench') : deskText('经典布局','Classic layout'), toggleLayout, 'quiet');
    toggle.id = 'desk-switch'; toggle.dataset.mode = String(classic);
    $('console-sidebar-meta').prepend(toggle);
    $('desk-mobile-switch')?.remove();
    const small = button(toggle.textContent, toggleLayout, 'quiet');
    small.id='desk-mobile-switch';
    $('console-account-menu').append(small);
  }
  root.classList.toggle('desk', !classic);
  root.classList.toggle('desk-folded', !classic && deskPreference('folded') === 'yes');
  const secondary = $('console-secondary-nav');
  const panel = $('tabs');
  const back = classic ? '' : deskAccountBack(platform, personal);
  const showSettings = !classic && (platform || !!back) && deskSettingsWidth.matches;
  deskSettingsPanel(showSettings, back);
  if (classic || back || (mobile && !showSettings)) {
    if (secondary.parentNode !== $('main-content')) $('console-section-region').after(secondary);
  } else if (secondary.parentNode !== panel) panel.prepend(secondary);
  if (!back) $('desk-settings-back')?.remove();
  else {
    const link = $('desk-settings-back') || element('a');
    link.id = 'desk-settings-back';
    link.href = back;
    link.textContent = deskText('← 返回全局设置', '← Back to global settings');
    if (!link.isConnected) secondary.before(link);
    const active = secondary.querySelector('[aria-current="page"]');
    if (showSettings && active) {
      const row = active.parentElement;
      row.scrollLeft += active.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - active.offsetWidth) / 2;
    }
  }
  if (classic) {
    for (const key of ['desk-rail','desk-context','desk-bar','desk-extra']) $(key)?.remove();
    root.classList.remove('desk-menu-open');
    return;
  }
  let rail = $('desk-rail'), context = $('desk-context'), bar = $('desk-bar');
  if (!rail) {
    rail = element('nav', '', 'desk-rail'); rail.id = 'desk-rail';
    rail.setAttribute('aria-label', deskText('工作模块','Modules'));
    context = element('div', '', 'desk-context'); context.id = 'desk-context';
    bar = element('div', '', 'desk-bar'); bar.id = 'desk-bar';
    root.append(rail);
    $('main-content').prepend(bar);
    panel.prepend(context);
    const extra = element('p', deskText('快捷入口','Shortcuts'), 'console-nav-label'); extra.id = 'desk-extra';
    panel.querySelector('.console-primary-nav').before(extra);
  }
  if (panel.firstElementChild !== context) panel.prepend(context);
  const parameters = projectQueryParams();
  const isBoard = parameters.get('layout') === 'board';
  if (mobile && project && id) {
    const group = document.createElement('optgroup');
    group.label = deskText('工作台','Workbench');
    const options = [
      [t('nav.board'),'overview/tasks?layout=board',view==='tasks' && isBoard],
      [deskText('任务列表','Task list'),'overview/tasks',view==='tasks' && !isBoard],
      [deskText('仓库概况','Repository'),'overview?view=reports',reports && !parameters.has('panel')],
      [deskText('专项报告','Reports'),'overview?view=reports&panel=extensions',reports && parameters.has('panel')],
      [deskText('角色负载','Role load'),'overview/roles',view==='roles'],
      [deskText('Issue 进展','Issues'),'overview/issues',view==='issues'],
      [deskText('PR 进展','Pull requests'),'overview/prs',view==='prs']
    ];
    for (const [label,suffix,selected] of options) group.append(new Option(label,path(suffix),false,selected));
    $('console-section').append(group);
    const chosen = options.find(item => item[2]);
    if (chosen) $('console-section').value=path(chosen[1]);
  }
  const routes = [
    ['project','folder',id ? 'overview' : 'projects'], ['repo','pulse','overview?view=reports'],
    ['tasks','board','overview/tasks?layout=board'], ['roles','users','overview/roles'],
    ['assistant','chat','management'], ['auto','calendar','schedules'],
    ['settings','gear',platform ? 'settings/access' : id ? 'basic' : me.role === 'super_admin' ? 'settings/access' : 'identity']
  ];
  if (mobile) {
    routes.splice(3,0,['inbox','inbox','inbox']);
    routes.splice(-1,0,['costs','chart','costs']);
  }
  const links = [];
  const put = (label, icon, href, active = false) => links.push({label, icon, href, active});
  if (mod === 'project') {
    if (id) put(deskText('全部项目','All projects'),'folder','#/projects');
    if (id) {
      put(t('nav.board'),'board',path('overview/tasks?layout=board'));
      put(deskText('Issue 进展','Issues'),'messages',path('overview/issues'));
      put(deskText('PR 进展','Pull requests'),'webhook',path('overview/prs'));
      put(deskText('公开看板配置','Board settings'),'chart',path('members?tab=board'));
    }
  } else if (mod === 'repo' && id) {
    put(deskText('仓库概况','Repository'),'pulse',path('overview?view=reports'),reports && !parameters.has('panel'));
    put(deskText('Issue 进展','Issues'),'messages',path('overview/issues'),view==='issues');
    put(deskText('PR 进展','Pull requests'),'webhook',path('overview/prs'),view==='prs');
    put(deskText('专项报告','Reports'),'chart',path('overview?view=reports&panel=extensions'),reports && parameters.has('panel'));
    put(deskText('公开看板配置','Board settings'),'gear',path('members?tab=board'));
  } else if (mod === 'tasks') {
    if (id) {
      put(t('nav.board'), 'board', path('overview/tasks?layout=board'), view === 'tasks' && isBoard && !parameters.has('trigger') || tab === 'task');
      put(deskText('任务列表','Task list'),'file',path('overview/tasks'),view === 'tasks' && !isBoard);
      put(t('nav.new_task').replace(/^[+＋]\s*/, ''),'plus',path('new-task'),part === 'new-task');
      put(deskText('定时触发','Scheduled'), 'calendar',path('overview/tasks?layout=board&trigger=scheduled'),view === 'tasks' && isBoard && parameters.get('trigger') === 'scheduled');
    }
    put(deskText('全部项目待处理','All inboxes'),'inbox','#/inbox',!id && part==='inbox');
  } else if (mod === 'roles' && id) {
    put(deskText('角色负载','Role load'),'pulse',path('overview/roles'),view==='roles');
    if (view === 'roles') put(deskText('角色与工作流','Roles and workflows'),'users',path('roles'));
  } else if (mod === 'auto' && id) {
    if (part !== 'schedules') put(deskText('定时与通知','Scheduling'),'calendar',path('schedules'));
  } else if (mod === 'assistant') {
    if (id) put(deskText('跨项目助手','All projects'),'messages','#/management');
  } else if (mod === 'settings' && id) {
    if (!platform && !personal) put(deskText('全部项目用量','All usage'),'chart','#/costs');
  }
  const selected = platform && secondary.querySelector('a[aria-current="page"]')?.textContent;
  if (selected && $('page-title')) $('page-title').textContent = selected;
  const signature = JSON.stringify([selected, showSettings, back, me.id, me.role, mod, id, repo?.full_name, links, location.hash, mobile, labels.project]);
  if (bar.dataset.signature === signature) return;
  bar.dataset.signature = signature;
  root.classList.remove('desk-menu-open');
  const badge = deskAnchor('#/projects', 'LaunchPad', null, 'desk-mark');
  badge.title = 'LaunchPad'; badge.setAttribute('aria-label','LaunchPad');
  rail.replaceChildren(badge);
  for (const [key, icon, page] of routes) {
    if (key === 'settings') {
      const find = button('', () => document.querySelector('.console-project-picker .quick-trigger')?.click(), 'quiet desk-search');
      find.append(consoleIcon('search'), element('span', t('quick.title'))); rail.append(find);
    }
    let control;
    if (!id && ['repo', 'roles', 'tasks', 'auto'].includes(key)) {
      control = button('', () => deskModulePicker(labels[key], page), 'quiet');
      control.append(consoleIcon(icon), element('span', labels[key]));
    } else control = deskAnchor(key === 'settings' && back ? back : path(page),labels[key],icon);
    if (key === mod) control.setAttribute('aria-current','true');
    control.dataset.module = key;
    control.title = key === 'costs' ? t('nav.costs') : labels[key];
    if (key === 'costs') control.setAttribute('aria-label',control.title);
    rail.append(control);
  }
  if (mobile) updateConsoleAssistant();
  context.replaceChildren();
  if (showSettings) {
    if (back) {
      const categories = settingsCategoryNav(null);
      deskCategoryIcons(categories);
      context.append(categories);
    }
    context.append(element('p',deskText('工作空间','Workspace'),'console-nav-label'),
      deskAnchor('#/identity/agent-tokens',t('nav.agent_tokens'),'package','desk-link'),
      deskAnchor('#/identity',t('nav.preferences'),'user','desk-link'),
      deskAnchor('#/costs',deskText('全部用量与成本','All usage'),'chart','desk-link'));
    if (back) {
      const active = location.hash.startsWith('#/identity/agent-tokens') ? '#/identity/agent-tokens' : '#/identity';
      context.querySelector('a[href="' + active + '"]').setAttribute('aria-current', 'location');
    }
  }
  if (links.length) context.append(element('p',labels[mod],'console-nav-label'));
  for (const {label, href, icon, active} of links) {
    const link = deskAnchor(href,label,icon,'desk-link');
    if (active) link.setAttribute('aria-current','location');
    context.append(link);
  }
  const fold = button('', () => {
    deskPreference('folded', root.classList.contains('desk-folded') ? 'no' : 'yes');
    syncConsoleShell();
  }, 'quiet desk-fold');
  fold.append(consoleIcon('board'));
  fold.title = deskText('展开或收起导航','Toggle navigation'); fold.setAttribute('aria-label',fold.title);
  const scope = button('', () => openScopePicker(scope), 'quiet desk-scope');
  scope.append(consoleIcon('folder'), element('span', repo && !platform && !back ? scopeRepository(repo) : deskText('工作空间','Workspace')),element('small','⌄'));
  scope.title = t('nav.switch_project');
  const caption = selected || links.find(link => link.active)?.label || (project ? projectSectionCaption(part) : platform ? t('nav.settings') : personal ? t('nav.preferences') : labels[mod]);
  bar.replaceChildren(fold,scope,element('span','/'));
  if (caption && caption !== labels[mod]) bar.append(element('span',labels[mod],'desk-parent'),element('span','/','desk-parent'));
  bar.append(element('strong',caption || labels[mod]));
  const quick = button('', () => document.querySelector('.console-project-picker .quick-trigger')?.click(), 'quiet desk-find');
  quick.append(consoleIcon('search'), element('span',deskText('搜索','Search')),element('kbd', /Mac/.test(navigator.platform)?'⌘ /':'Ctrl /'));
  bar.append(quick);
  if (part !== 'new-task' && !platform && !personal && !view && tab !== 'task') bar.append(deskAnchor(path('new-task'),t('nav.new_task').replace(/^[+＋]\s*/, ''),'plus','desk-create'));
}


// Server-side search and paging decide which repositories this page can show.
function deskDirectory(rows, pending, unreadable) {
  const host = $('rows');
  const nav = element('div','','desk-stats desk-directory');
  nav.setAttribute('role','group');
  nav.setAttribute('aria-label',deskText('筛选本页项目','Filter projects on this page'));
  const choices = [
    ['all',deskText('全部仓库','All repositories'),'folder',()=>true],
    ['enabled',deskText('已启用','Enabled'),'pulse',row=>row.registered !== false && row.enabled],
    ['disabled',deskText('已停用','Disabled'),'gear',row=>row.registered !== false && !row.enabled],
    ['pending',deskText('待接入','Pending'),'inbox',row=>row.registered === false]
  ];
  const selected = $('desk-directory')?.dataset.filter || 'all';
  $('desk-directory')?.remove();
  nav.id = 'desk-directory';
  const apply = (key,matches) => {
    nav.dataset.filter=key;
    const ids = new Set(rows.filter(matches).map(row=>String(row.id)));
    for (const item of nav.children) item.setAttribute('aria-pressed',String(item.dataset.filter === key));
    for (const line of host.querySelectorAll('.project-list-row')) line.hidden = !ids.has(line.dataset.repositoryId);
    for (const group of host.querySelectorAll('.project-owner-group:not(.project-pending-group)')) group.hidden = !group.querySelector('.project-list-row:not([hidden])');
    for (const item of host.querySelectorAll('.project-pending-group')) item.hidden = !['all','pending'].includes(key);
  };
  let choice=choices[0];
  for (const option of choices) {
    const [key,label,icon,matches]=option;
    const item=button('',()=>apply(key,matches),'quiet desk-stat');
    const total=rows.filter(matches).length + (key==='pending' || key==='all' ? pending.length : 0);
    item.dataset.filter=key;
    item.disabled = !total && key!=='all';
    item.append(consoleIcon(icon),element('span',label),element('strong',key==='pending' && unreadable?'—':String(total)));
    nav.append(item);
    if (key===selected && !item.disabled) choice=option;
  }
  host.before(nav);
  apply(choice[0],choice[3]);
}
