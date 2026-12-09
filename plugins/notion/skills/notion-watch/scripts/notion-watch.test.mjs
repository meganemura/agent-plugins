// Tests notion-watch.mjs through its command line, against a fake `ntn` that serves
// JSON from files in a fixture folder. The tests never reach a real Notion workspace.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'notion-watch.mjs');
const PAGE = '00000000000000000000000000000001';

// CommonJS on purpose: a file named `ntn` has no extension that tells node it is a module.
const FAKE_NTN = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const dir = process.env.NTN_FIXTURE_DIR;
const args = process.argv.slice(2);
// The real \`ntn api\` reads stdin as the request body and waits for its end.
fs.readFileSync(0);
const failFile = path.join(dir, 'fail');
const failed = fs.existsSync(failFile);
const file = args[1].startsWith('v1/comments') ? 'comments.json' : 'markdown.json';
const body = fs.readFileSync(failed ? failFile : path.join(dir, file), 'utf8');
// Log after the read: a logged call means the fixture it saw is already fixed.
fs.appendFileSync(path.join(dir, 'calls.log'), args.join(' ') + '\\n');
if (failed) {
  process.stderr.write(body);
  process.exit(1);
}
process.stdout.write(body);
`;

const cleanups = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()();
});

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'notion-watch-test-'));
  const fixtures = path.join(root, 'fixtures');
  const bin = path.join(root, 'bin');
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(fixtures);
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'ntn'), FAKE_NTN, { mode: 0o755 });
  cleanups.push(() => fs.rmSync(root, { recursive: true, force: true }));

  const env = {
    ...process.env,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    NTN_FIXTURE_DIR: fixtures,
    NOTION_WATCH_INTERVAL_MS: '100',
  };
  const t = {
    stateDir,
    setMarkdown(markdown, { truncated = false } = {}) {
      fs.writeFileSync(path.join(fixtures, 'markdown.json'), JSON.stringify({ markdown, truncated, unknown_block_ids: [] }));
    },
    setComments(comments) {
      const results = comments.map(({ id, discussion, author, text }) => ({
        object: 'comment',
        id,
        discussion_id: discussion,
        created_by: { object: 'user', id: author },
        rich_text: [{ type: 'text', plain_text: text }],
      }));
      fs.writeFileSync(path.join(fixtures, 'comments.json'), JSON.stringify({ results, has_more: false, next_cursor: null }));
    },
    failWith(message) { fs.writeFileSync(path.join(fixtures, 'fail'), message); },
    recover() { fs.rmSync(path.join(fixtures, 'fail'), { force: true }); },
    calls() {
      try { return fs.readFileSync(path.join(fixtures, 'calls.log'), 'utf8').split('\n').filter(Boolean); } catch { return []; }
    },
    // One poll asks for the markdown once, so this counts polls.
    markdownCalls() { return t.calls().filter((c) => c.includes('/markdown')).length; },
    mark(page = PAGE) {
      return spawnSync('node', [script, 'mark', page, stateDir], { env, encoding: 'utf8' });
    },
    follow(page = PAGE, { intervalMs } = {}) {
      const child = spawn('node', [script, 'follow', page, stateDir], {
        env: intervalMs ? { ...env, NOTION_WATCH_INTERVAL_MS: String(intervalMs) } : env,
      });
      cleanups.push(() => child.kill());
      const follower = { out: '', err: '', child };
      child.stdout.on('data', (d) => { follower.out += d; });
      child.stderr.on('data', (d) => { follower.err += d; });
      return follower;
    },
  };
  t.setMarkdown('# Plan\n\nFirst line\nSecond line\n');
  t.setComments([]);
  return t;
}

// A real agent writes and then runs mark, and a poll can land between the two. The tests
// that model "write, then mark" poll slowly and start right after a poll, so no poll lands in the gap.
const SLOW_POLL_MS = 800;
async function followBetweenPolls(t) {
  const before = t.calls().length;
  const f = t.follow(PAGE, { intervalMs: SLOW_POLL_MS });
  await until(() => t.calls().length >= before + 2, 'the first poll');
  return f;
}

async function until(condition, what) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail(`timed out waiting for ${what}`);
}

test('a text edit by the person prints the removed and the added lines', async () => {
  const t = setup();
  assert.equal(t.mark().status, 0);
  const f = t.follow();
  t.setMarkdown('# Plan\n\nFirst line\nSecond line, edited\nThird line\n');
  await until(() => f.out.includes('Third line'), 'the report');
  assert.equal(f.out, [
    `${PAGE} changed in Notion.`,
    '- Second line',
    '+ Second line, edited',
    '+ Third line',
    '',
  ].join('\n'));
});

test('a removed line prints as a minus line', async () => {
  const t = setup();
  t.mark();
  const f = t.follow();
  t.setMarkdown('# Plan\n\nSecond line\n');
  await until(() => f.out.includes('- First line'), 'the report');
  assert.equal(f.out, `${PAGE} changed in Notion.\n- First line\n`);
});

test('a new comment prints the discussion, the author and the text', async () => {
  const t = setup();
  t.mark();
  const f = t.follow();
  t.setComments([{ id: 'c1', discussion: 'd1', author: 'user-1', text: 'Why this order?' }]);
  await until(() => f.out.includes('comment'), 'the report');
  assert.equal(f.out, `${PAGE} changed in Notion.\ncomment d1 by user-1: "Why this order?"\n`);
});

test('a comment that is resolved or deleted prints as gone', async () => {
  const t = setup();
  t.setComments([{ id: 'c1', discussion: 'd1', author: 'user-1', text: 'Why this order?' }]);
  t.mark();
  const f = t.follow();
  t.setComments([]);
  await until(() => f.out.includes('resolved'), 'the report');
  assert.equal(f.out, `${PAGE} changed in Notion.\nresolved or deleted comment d1: "Why this order?"\n`);
});

test('a comment that was there at mark time is not reported', async () => {
  const t = setup();
  t.setComments([{ id: 'c1', discussion: 'd1', author: 'user-1', text: 'Old question' }]);
  t.mark();
  const f = t.follow();
  const polls = t.markdownCalls();
  await until(() => t.markdownCalls() >= polls + 3, 'three polls');
  assert.equal(f.out, '');
});

test('an agent write followed by mark prints nothing', async () => {
  const t = setup();
  t.mark();
  const f = await followBetweenPolls(t);
  t.setMarkdown('# Plan\n\nFirst line\nSecond line\nAdded by the agent\n');
  t.setComments([{ id: 'c2', discussion: 'd2', author: 'bot-1', text: 'Reply by the agent' }]);
  assert.equal(t.mark().status, 0);
  const polls = t.markdownCalls();
  await until(() => t.markdownCalls() >= polls + 3, 'three polls');
  assert.equal(f.out, '');
});

test('a person edit after the agent write is reported alone', async () => {
  const t = setup();
  t.mark();
  const f = await followBetweenPolls(t);
  t.setMarkdown('# Plan\n\nFirst line\nSecond line\nAdded by the agent\n');
  t.mark();
  t.setMarkdown('# Plan\n\nFirst line\nSecond line\nAdded by the agent\nPerson note\n');
  await until(() => f.out.includes('Person note'), 'the report');
  assert.equal(f.out, `${PAGE} changed in Notion.\n+ Person note\n`);
});

test('a truncated page adds one line that says the diff is partial', async () => {
  const t = setup();
  t.setMarkdown('# Plan\n', { truncated: true });
  t.mark();
  const f = t.follow();
  t.setMarkdown('# Plan\n\nNew line\n', { truncated: true });
  await until(() => f.out.includes('New line'), 'the report');
  const lines = f.out.split('\n');
  assert.equal(lines[0], `${PAGE} changed in Notion.`);
  assert.match(lines[1], /truncated/);
  assert.equal(lines.filter((l) => /truncated/.test(l)).length, 1);
});

test('an ntn failure prints once, polling goes on, and recovery prints once', async () => {
  const t = setup();
  t.mark();
  t.failWith('boom: connection refused\nsecond stderr line\n');
  const f = t.follow();
  await until(() => f.out.includes('ntn failed'), 'the failure line');
  const polls = t.calls().length;
  await until(() => t.calls().length >= polls + 3, 'more polls during the failure');
  assert.equal(f.out, 'ntn failed: boom: connection refused\n');
  t.recover();
  await until(() => f.out.includes('ntn works again.'), 'the recovery line');
  assert.equal(f.out, 'ntn failed: boom: connection refused\nntn works again.\n');
  const polls2 = t.markdownCalls();
  await until(() => t.markdownCalls() >= polls2 + 2, 'polls after recovery');
  assert.equal(f.out, 'ntn failed: boom: connection refused\nntn works again.\n');
});

test('a different ntn failure prints again', async () => {
  const t = setup();
  t.mark();
  t.failWith('first problem\n');
  const f = t.follow();
  await until(() => f.out.includes('first problem'), 'the first failure');
  t.failWith('second problem\n');
  await until(() => f.out.includes('second problem'), 'the second failure');
  assert.equal(f.out, 'ntn failed: first problem\nntn failed: second problem\n');
});

test('mark exits 1 with the ntn error when ntn fails', () => {
  const t = setup();
  t.failWith('not authorized\n');
  const r = t.mark();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /ntn failed: not authorized/);
});

test('follow exits 1 when mark has not run', async () => {
  const t = setup();
  const f = t.follow();
  await new Promise((resolve) => f.child.once('exit', (code) => resolve(assert.equal(code, 1))));
  assert.match(f.err, /run mark first/);
});

test('a Notion URL gives the page id to ntn', () => {
  const t = setup();
  const r = t.mark(`https://www.notion.so/workspace/Some-Title-${PAGE}?pv=4#00000000000000000000000000000002`);
  assert.equal(r.status, 0);
  assert.ok(t.calls().includes(`api v1/pages/${PAGE}/markdown`), t.calls().join('\n'));
  assert.ok(t.calls().includes(`api v1/comments block_id==${PAGE} page_size==100`), t.calls().join('\n'));
});

test('a dashed page id gives the same page id to ntn', () => {
  const t = setup();
  const r = t.mark('00000000-0000-0000-0000-000000000001');
  assert.equal(r.status, 0);
  assert.ok(t.calls().includes(`api v1/pages/${PAGE}/markdown`), t.calls().join('\n'));
});

test('an argument without a page id exits 2', () => {
  const t = setup();
  const r = t.mark('not-a-page');
  assert.equal(r.status, 2);
});
