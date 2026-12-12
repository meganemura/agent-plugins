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
const guide = plugins.find(plugin => plugin.name === 'tydy');
const reshape = plugins.find(plugin => plugin.name === 'reshape');

test('reshape depends on the upstream skill on main and uses its qualified name', () => {
  const manifest = JSON.parse(read(join(reshape.source, '.claude-plugin/plugin.json')));
  assert.ok(manifest.dependencies.includes(guide.name));
  assert.deepEqual(guide.source, {
    source: 'git-subdir', url: 'https://github.com/meganemura/tydy.git', ref: 'main', path: 'skills'
  });
  assert.equal(guide.strict, false);
  assert.equal(guide.version, undefined, 'let Claude Code identify the installed revision');
  assert.deepEqual(guide.skills, ['./tydy']);
  assert.match(read(join(reshape.source, 'skills/tydy/SKILL.md')), /`tydy:tydy`/);
});

test('installing reshape also loads the Ruby operation guide', {
  skip: process.env.TEST_TYDY_INSTALL !== '1' && 'set TEST_TYDY_INSTALL=1 with Claude Code and GitHub access'
}, t => {
  const home = mkdtempSync(join(tmpdir(), 'reshape-plugin-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const claude = (...args) => execFileSync('claude', ['plugin', ...args], {
    cwd: home, encoding: 'utf8', timeout: 90_000,
    env: {
      ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1'
    }
  });
  claude('marketplace', 'add', root);
  claude('install', 'reshape@meganemura');
  const installed = JSON.parse(claude('list', '--json'));
  for (const id of ['reshape@meganemura', 'tydy@meganemura']) {
    const plugin = installed.find(entry => entry.id === id);
    assert.ok(plugin?.enabled && !plugin.errors?.length, JSON.stringify(plugin));
  }
  const { installPath } = installed.find(entry => entry.id === 'tydy@meganemura');
  const skillDir = join(installPath, 'tydy');
  const skill = readFileSync(join(skillDir, 'SKILL.md'), 'utf8');
  assert.match(skill, /^name: tydy$/m);
  // Follow the installed guide so a new topic needs no matching list in reshape.
  const topics = [...skill.matchAll(/\]\((references\/[\w-]+\.md)(?:#[^)]*)?\)/g)];
  assert.ok(topics.length, 'expected links to the operation guides');
  for (const [, path] of topics) {
    assert.ok(readFileSync(join(skillDir, path), 'utf8').trim(), `empty guide: ${path}`);
  }
  assert.match(claude('details', 'tydy@meganemura'), /Skills \(1\)\s+tydy\b/);
});
