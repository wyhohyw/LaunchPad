import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { consoleModulePaths, readConsoleScriptSync } from '../../../../dist/console/modules.js';

test('a console manifest concatenates its modules in order', () => {
  const parts = ['a.js', 'b.js'].map(file => readFileSync('test/fixtures/console-modules/parts/' + file, 'utf8'));
  assert.equal(readConsoleScriptSync('test/fixtures/console-modules/entry.js'), parts.join(''));
});

test('a script that is not a manifest is left unchanged', () => {
  const raw = readFileSync('test/fixtures/console-modules/parts/a.js', 'utf8');
  assert.equal(readConsoleScriptSync('test/fixtures/console-modules/parts/a.js'), raw);
  assert.equal(consoleModulePaths('function ready() {}\n'), null);
});

test('a manifest with a path outside its directory is refused', () => {
  assert.throws(() => readConsoleScriptSync('test/fixtures/console-modules/escape.js'), /escapes its directory/);
});

test('a manifest that does not match the grammar is refused', () => {
  assert.throws(() => consoleModulePaths('/** @console-modules\n * Not a path\n */\n'), /malformed/);
});

test('Windows line endings preserve module order and strict manifest validation', () => {
  const manifest = '/** @console-modules\r\n * app/state.js\r\n * app/api.js\r\n */\r\n';
  assert.deepEqual(consoleModulePaths(manifest), ['app/state.js', 'app/api.js']);
  assert.throws(() => consoleModulePaths(manifest.replace('app/api.js', 'Not a path')), /malformed/);
});

// The split keeps the original source order. These names are far apart in each page, so a module
// listed too early or too late fails here before a browser test has to draw the page.
test('split console pages still define their entry functions in source order', () => {
  const pages = {
    'static/project.js': ['function renderProject', 'function projectPermissionsPolicyForm', 'function membersSection', 'function schedulesSection', 'function projectAdminSection'],
    'static/views.js': ['function openTask', 'function renderTimeline', 'function installedActions'],
    'static/channels.js': ['async function renderFeishuBindingsPage', 'async function channelSchedules', 'function channelLink'],
    'static/roles.js': ['function rolesConsole', 'function roleSettingsCard'],
    'static/settings.js': ['function settingsRoute', 'function renderSettings(', 'function retentionCard(', 'const settingsCards =', 'function installationDetail', 'function serviceRoleCard'],
    'static/onboarding.js': ['function wizardForm', 'function githubLoginForm', 'async function renderOnboarding'],
    'static/app.js': ['async function api', 'async function route', 'async function render'],
    'static/management.js': ['function renderManagementMarkdown(', 'function managementChatState(', 'function managementReceiptBody(', 'async function openManagementChat(', 'async function renderManagement('],
  };
  for (const [file, markers] of Object.entries(pages)) {
    const source = readConsoleScriptSync(file);
    assert.equal(source.includes('@console-modules'), false, file);
    let at = -1;
    for (const marker of markers) {
      const next = source.indexOf(marker);
      assert.ok(next > at, `${file} missing ${marker}`);
      at = next;
    }
  }
});
