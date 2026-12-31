// Keep the default suite offline. Opt in to installing the real dependency from GitHub.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const { plugins } = JSON.parse(read('.claude-plugin/marketplace.json'));
const pd = plugins.find(plugin => plugin.name === 'polylinedb');

test('kitchen loads project skills through the upstream polylinedb plugin', () => {
  const manifest = JSON.parse(read('plugins/kitchen/.claude-plugin/plugin.json'));
  assert.ok(manifest.dependencies.includes(pd.name));
  assert.equal(pd.source.source, 'url');
  assert.equal(pd.source.url, 'https://github.com/meganemura/polylinedb.git');
  assert.match(pd.source.sha, /^[a-f0-9]{40}$/);
  assert.equal(pd.skills, undefined);
  for (const path of ['README.md', 'README.ja.md']) assert.match(read(path), /\/polylinedb:pd-run/);
});

test('installing kitchen installs the pinned polylinedb plugin and the project skills', {
  skip: process.env.TEST_PD_INSTALL !== '1' && 'set TEST_PD_INSTALL=1 with Claude Code and GitHub access'
}, t => {
  const home = mkdtempSync(join(tmpdir(), 'kitchen-plugin-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const claude = (...args) => execFileSync('claude', ['plugin', ...args], {
    cwd: home, encoding: 'utf8', timeout: 90_000,
    env: {
      ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1'
    }
  });
  claude('marketplace', 'add', root);
  claude('install', 'kitchen@meganemura');
  const installed = JSON.parse(claude('list', '--json'));
  for (const id of ['kitchen@meganemura', 'polylinedb@meganemura']) {
    const plugin = installed.find(entry => entry.id === id);
    assert.ok(plugin?.enabled && !plugin.errors?.length, JSON.stringify(plugin));
  }
  const { installPath } = installed.find(entry => entry.id === 'polylinedb@meganemura');
  for (const name of ['polylinedb', 'pd-run', 'pd-reorganize']) {
    const skill = readFileSync(join(installPath,'skills',name,'SKILL.md'),'utf8');
    assert.ok(skill.startsWith('---\nname: ' + name + '\n'));
    if (name === "pd-run") {
      assert.match(skill, /guide=start/);
      assert.match(skill.replace(/\s+/g," "), /saved project and session_id via pd_run, without guide or entry/);
      assert.match(skill, /known_version/);
      assert.match(skill, /entry="1"/);
    }
  }
});

test('pd-run is the default and kitchen is available only for explicit legacy use', () => {
  assert.equal(pd.source.ref, undefined);
  assert.match(plugins.find(p => p.name === 'kitchen').description, /scheduled for removal/);
  assert.match(read('plugins/kitchen/skills/ticket/SKILL.md'), /^disable-model-invocation: true$/m);
  for (const path of ['README.md', 'README.ja.md']) {
    assert.doesNotMatch(read(path), /plugin install kitchen@/);
    assert.match(read(path), /plugin install polylinedb@meganemura/);
  }
});
