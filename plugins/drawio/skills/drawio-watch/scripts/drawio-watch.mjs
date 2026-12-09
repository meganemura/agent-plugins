// Reports which cells of a .drawio file changed on each save, and which values
// the agent wrote did not survive draw.io's merge.
//   node drawio-watch.mjs follow <file> <stateDir>         prints one report per save, keeps running
//   node drawio-watch.mjs mark   <file> <stateDir> [json]  after the agent writes: accept the file, add expected values
import fs from 'node:fs';
import path from 'node:path';

const [mode, file, stateDir, expectJson] = process.argv.slice(2);
const seenPath = path.join(stateDir, 'seen.drawio');
const expectPath = path.join(stateDir, 'expect.json');
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };

function cells(xml) {
  const out = new Map();
  let cur = null;
  for (const m of xml.matchAll(/<(\/?)(UserObject|object|mxCell|mxGeometry)\b([^>]*?)(\/?)>/g)) {
    const [, close, tag, attrText] = m;
    if (close) { if (tag !== 'mxGeometry' && tag !== 'mxCell') cur = null; continue; }
    const a = Object.fromEntries([...attrText.matchAll(/([\w:-]+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
    if (a.id && tag !== 'mxGeometry') { cur = a.id; out.set(cur, out.get(cur) ?? {}); }
    if (!cur) continue;
    const c = out.get(cur);
    if (tag === 'mxGeometry') { c.geometry = ['x', 'y', 'width', 'height'].map(k => a[k] ?? '').join(','); continue; }
    if (a.label !== undefined) c.text = a.label;
    if (a.value !== undefined) c.text = a.value;
    for (const k of ['style', 'source', 'target']) if (a[k] !== undefined) c[k] = a[k];
  }
  return out;
}

function report(before, after, expect) {
  const lines = [];
  const b = cells(before), a = cells(after);
  for (const [id, c] of a) {
    const o = b.get(id);
    if (!o) { lines.push(`added ${id}: ${JSON.stringify(c.text ?? '')}`); continue; }
    for (const k of Object.keys({ ...o, ...c })) if (o[k] !== c[k]) lines.push(`changed ${id}.${k}: ${JSON.stringify(o[k] ?? '')} -> ${JSON.stringify(c[k] ?? '')}`);
  }
  for (const [id, o] of b) if (!a.has(id)) lines.push(`removed ${id}: ${JSON.stringify(o.text ?? '')}`);
  for (const [id, fields] of Object.entries(expect)) for (const [k, v] of Object.entries(fields)) {
    const now = a.get(id)?.[k];
    if (now !== v) lines.push(`LOST your ${id}.${k}: wrote ${JSON.stringify(v)}, file has ${now === undefined ? 'no such cell' : JSON.stringify(now)}`);
  }
  return lines;
}

fs.mkdirSync(stateDir, { recursive: true });
if (mode === 'mark') {
  // A broken file makes draw.io drop cells on its next sync, so refuse to accept one.
  const stack = [];
  for (const m of read(file).replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([\w:-]+)\b[^>]*?(\/?)>/g)) {
    if (m[0].startsWith('<?') || m[3]) continue;
    if (!m[1]) { stack.push(m[2]); continue; }
    const open = stack.pop();
    if (open !== m[2]) { console.error(`broken XML: <${open}> closed by </${m[2]}>. Fix the file before draw.io syncs it.`); process.exit(1); }
  }
  if (stack.length) { console.error(`broken XML: unclosed ${stack.join(' > ')}`); process.exit(1); }
  fs.writeFileSync(seenPath, read(file));
  const expect = JSON.parse(read(expectPath) ?? '{}');
  for (const [id, f] of Object.entries(JSON.parse(expectJson ?? '{}'))) expect[id] = { ...expect[id], ...f };
  fs.writeFileSync(expectPath, JSON.stringify(expect, null, 1));
  process.exit(0);
}
setInterval(() => {
  const now = read(file), seen = read(seenPath);
  if (now === null || seen === null || now === seen) return;
  const lines = report(seen, now, JSON.parse(read(expectPath) ?? '{}'));
  fs.writeFileSync(seenPath, now);
  process.stdout.write(`${path.basename(file)} was saved by the editor.\n${lines.join('\n') || 'no cell changed'}\n`);
}, 1000);
