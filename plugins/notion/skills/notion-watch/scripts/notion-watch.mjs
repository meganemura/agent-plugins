// Reports what a person changes in a Notion page (page text and page comments)
// while an agent edits the same page. It reads the page through the `ntn` CLI.
//   node notion-watch.mjs follow <page> <stateDir>  polls the page, prints one report per change, keeps running
//   node notion-watch.mjs mark   <page> <stateDir>  accepts the page as it is now; the agent runs it after each write
// <page> is a page id (with or without dashes) or a Notion URL.
// It does not write to Notion. It does not tell the agent's changes from the person's:
// `mark` does that, because everything the agent wrote is accepted before the next poll.
// It does not see inline comments on blocks or the comments after the first 100.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

// Notion allows about 3 requests per second per connection, and one poll costs 2.
// The env override exists for tests only.
const POLL_MS = Number(process.env.NOTION_WATCH_INTERVAL_MS) || 10_000;
// The LCS table needs one cell per pair of changed lines. Above this size the report
// lists the whole changed block as removed and added instead of building a huge table.
const MAX_DIFF_CELLS = 4_000_000;

const [mode, pageArg, stateDir] = process.argv.slice(2);
if (!['mark', 'follow'].includes(mode) || !pageArg || !stateDir) {
  console.error('usage: node notion-watch.mjs <mark|follow> <page> <stateDir>');
  process.exit(2);
}
const page = pageId(pageArg);
if (!page) {
  console.error(`no page id (32 hex digits) in ${pageArg}`);
  process.exit(2);
}
const seenPath = path.join(stateDir, 'seen.json');

// The query and the fragment can hold other ids: a block anchor, a database view.
function pageId(arg) {
  const runs = arg.replace(/[?#].*$/, '').match(
    /(?<![0-9a-f])(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?![0-9a-f])/gi);
  return runs ? runs.at(-1).replaceAll('-', '').toLowerCase() : null;
}

const firstLine = (text) => String(text).split('\n').find((l) => l.trim())?.trim() ?? '';

function ntn(args) {
  return new Promise((resolve, reject) => {
    // `ntn api` reads an open stdin as the request body and waits for its end, so close it.
    execFile('ntn', args,{ timeout: 30_000, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(firstLine(stderr) || firstLine(err.message) || 'ntn exited with an error'));
      let json;
      try { json = JSON.parse(stdout); } catch { return reject(new Error('ntn printed output that is not JSON')); }
      if (json?.object === 'error') return reject(new Error(`${json.code}: ${json.message}`));
      resolve(json);
    }).stdin.end();
  });
}

// A snapshot is { markdown, truncated, comments: Map<comment id, { discussion, author, text }> }.
async function takeSnapshot() {
  const md = await ntn(['api', `v1/pages/${page}/markdown`]);
  const list = await ntn(['api', 'v1/comments', `block_id==${page}`, 'page_size==100']);
  if (typeof md.markdown !== 'string' || !Array.isArray(list.results)) throw new Error('ntn returned an unexpected shape');
  const comments = new Map(list.results.map((c) => [c.id, {
    discussion: c.discussion_id,
    author: c.created_by?.id ?? 'unknown',
    text: (c.rich_text ?? []).map((t) => t.plain_text).join(''),
  }]));
  return { markdown: md.markdown, truncated: md.truncated === true, comments };
}

const encode = (s) => JSON.stringify({ ...s, comments: [...s.comments] });
const decode = (text) => { const s = JSON.parse(text); return { ...s, comments: new Map(s.comments) }; };
const readSeen = () => { try { return fs.readFileSync(seenPath, 'utf8'); } catch { return null; } };

// The rename keeps `follow` from reading a half-written file while `mark` writes it.
function writeSeen(snapshot) {
  fs.mkdirSync(stateDir, { recursive: true });
  const tmp = `${seenPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, encode(snapshot));
  fs.renameSync(tmp, seenPath);
}

// Only the changed lines, in order. No context lines: the agent finds the place by the text.
function changedLines(before, after) {
  if (before === after) return [];
  const a = before.split('\n'), b = after.split('\n');
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail), y = b.slice(head, b.length - tail);
  const out = [];
  if (x.length * y.length > MAX_DIFF_CELLS) {
    for (const l of x) out.push(`- ${l}`);
    for (const l of y) out.push(`+ ${l}`);
    return out;
  }
  const lcs = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) {
    lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; }
    else if (j >= y.length || (i < x.length && lcs[i + 1][j] >= lcs[i][j + 1])) out.push(`- ${x[i++]}`);
    else out.push(`+ ${y[j++]}`);
  }
  return out;
}

function report(before, after) {
  const lines = changedLines(before.markdown, after.markdown);
  for (const [id, c] of after.comments) {
    const old = before.comments.get(id);
    if (!old) lines.push(`comment ${c.discussion} by ${c.author}: ${JSON.stringify(c.text)}`);
    else if (old.text !== c.text) lines.push(`edited comment ${c.discussion} by ${c.author}: ${JSON.stringify(c.text)}`);
  }
  for (const [id, c] of before.comments) {
    if (!after.comments.has(id)) lines.push(`resolved or deleted comment ${c.discussion}: ${JSON.stringify(c.text)}`);
  }
  if (lines.length && after.truncated) lines.unshift('The page is truncated. The + and - lines cover only the part Notion returned.');
  return lines;
}

if (mode === 'mark') {
  try {
    writeSeen(await takeSnapshot());
  } catch (e) {
    console.error(`ntn failed: ${e.message}`);
    process.exit(1);
  }
  process.exit(0);
}

// Every printed line wakes the agent, so an error prints once until it changes or clears.
let failure = null;
async function poll() {
  const seenText = readSeen();
  if (seenText === null) {
    console.error(`no seen state in ${stateDir}: run mark first`);
    process.exit(1);
  }
  let now;
  try {
    now = await takeSnapshot();
  } catch (e) {
    if (e.message !== failure) process.stdout.write(`ntn failed: ${e.message}\n`);
    failure = e.message;
    return;
  }
  if (failure !== null) { failure = null; process.stdout.write('ntn works again.\n'); }
  // A `mark` that ran while ntn was fetching accepted a newer state than this snapshot
  // can tell from the person's edits. Drop the snapshot and compare again on the next poll.
  if (readSeen() !== seenText) return;
  const lines = report(decode(seenText), now);
  if (!lines.length) return;
  writeSeen(now);
  process.stdout.write(`${page} changed in Notion.\n${lines.join('\n')}\n`);
}

for (;;) {
  await poll();
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}
