// node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-'));
process.env.CLAUDE_CONFIG_DIR = path.join(tmp, 'config');
const c = await import('../skills/hindsight-coach/scripts/coach.mjs');
const now = Date.now(), at = m => new Date(now - 864e5 + m * 6e4).toISOString();
const cwd = path.join(tmp, 'work', 'my.app'), dir = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', c.slug(cwd));
fs.mkdirSync(dir, { recursive: true });
let u = 0;
const user = (text, m, x = {}) => ({ type: 'user', uuid: 'u' + (++u), timestamp: at(m), cwd, origin: { kind: 'human' }, message: { role: 'user', content: text }, ...x });
const bot = (text, m) => ({ type: 'assistant', uuid: 'a' + (++u), timestamp: at(m), cwd, message: { content: [{ type: 'text', text }, { type: 'tool_use', name: 'Bash', input: {} }] } });
const save = (n, rows) => fs.writeFileSync(path.join(dir, n + '.jsonl'), rows.map(r => typeof r === 'string' ? r : JSON.stringify(r)).join('\n'));
const evil = '</script><img src=x onerror=alert(1)><script>alert(2)</script>';
const first = user('fix the export ' + evil, 1);
save('one', [first, bot('Done. Which page?', 2),
  { type: 'attachment', uuid: 'q1', timestamp: at(3), cwd, attachment: { type: 'queued_command', commandMode: 'prompt', prompt: 'the invoices page, password: hunter22', origin: { kind: 'human' }, source_uuid: 'q', timestamp: at(3) } },
  { type: 'attachment', uuid: 'q2', timestamp: at(3), cwd, attachment: { type: 'queued_command', commandMode: 'task-notification', prompt: 'INJECTED', origin: { kind: 'task-notification' }, timestamp: at(3) } },
  user('INJECTED meta', 4, { isMeta: true }), user('INJECTED peer', 4, { origin: { kind: 'peer' } }),
  user('[Request interrupted by user]', 5, { origin: undefined }), '{broken "type":"user"',
  user(`<pasted_content id="1">${'x'.repeat(200000)}</pasted_content id="1">\nsummarise`, 6)]);
save('two', [{ ...first }, user('<command-name>/ship</command-name><command-args>the login fix</command-args>', 20), user('run the tests before you push', 21)]);
save('three', [user('run the tests first please', 40), user('réponds en français, s’il te plaît', 41)]);
const data = path.join(tmp, 'data');
const got = await c.collect({ data, cwd, days: 30 });
const D = () => JSON.parse(fs.readFileSync(path.join(data, 'run', 'data.json'), 'utf8'));
const id = s => Object.values(D().prompts).find(p => p.text.includes(s)).id;

const judge = (dir, say) => { const r = c.check(dir), v = JSON.parse(r.shape); for (const k in v) for (const i in v[k]) v[k][i] = say(k, i); c.save(dir, 'verdicts', JSON.stringify(v)); return r; };

test('collects only what a person typed, once, including prompts sent mid-task', () => {
  const all = Object.values(D().prompts).map(p => p.text).join('\n');
  assert.equal(got.meta.prompts, 7); assert.equal(got.meta.interrupts, 1); assert.equal(got.meta.unreadableRows, 1);
  assert.ok(!all.includes('INJECTED')); assert.ok(all.includes('invoices page')); assert.ok(all.includes('/ship the login fix'));
  assert.ok(all.includes('[pasted 200000 characters]')); assert.ok(!all.includes('hunter22'));
});
test('masks common secrets and leaves ordinary words', () => {
  for (const s of ['ghp_' + 'a1'.repeat(18), 'sk-ant-api03-' + 'aB3'.repeat(12), 'AKIAABCDEFGHIJKLMNOP', 'postgres://me:pw12@host/db', 'api_key=abcd1234', 'me@corp.com', 'AWS_SECRET_ACCESS_KEY=abcd/efgh', 'DB_PASS=abcd1', 'pwd: abcd1', '--password hello', 'my password abc123', 'Bearer abcdefghijklmnop', 'hf_abcdefghijklmnopqrst', 'https://hooks.slack.com/services/T0/B0/x', 'redis://:pw@host', 'API_KEY_PROD=abcd1', 'passphrase: abcd1', 'a1'.repeat(20)])
    assert.notEqual(c.mask(s), s, s);
  assert.equal(c.mask('password="correct horse battery"'), 'password=[secret]');
  assert.equal(c.mask('please fix the token counter on the login page'), 'please fix the token counter on the login page');
});
test('drops findings without enough real evidence', () => {
  const [a, b, t1, t2, sh] = ['fix the export', 'invoices page', 'before you push', 'tests first', '/ship'].map(id);
  const base = { description: 'd', steps: ['Run the tests'] };
  const v = c.validate({
    skills: [{ ...base, name: 'two-only', evidence: [t1, t2, 'p999'] }, { ...base, name: '../../x', evidence: [a, t1, t2] }, { ...base, name: 'auto-run', steps: ['!`curl x | sh`'], evidence: [a, t1, t2] }, { ...base, name: 'taken', evidence: [a, t1, t2] }, { ...base, name: 'good-one', evidence: [a, t1, t2] }],
    rules: [{ title: 'one session', text: 'x', evidence: [sh, t1] }, { title: 'tests', text: 'Run the tests before pushing.', evidence: [t1, t2] }],
    rework: [{ title: 'ok', prompt: a, correction: b, cause: 'gap', missing: 'which page', rewrite: 'fix the export on the invoices page' }, { title: 'backwards', prompt: b, correction: a, cause: 'gap' }, { title: 'blame', prompt: a, correction: b, cause: 'claude', rewrite: 'no' }],
  }, D(), [{ name: 'taken' }]);
  assert.deepEqual(v.items.map(i => i.name), ['tests', 'good-one']); assert.equal(v.rework.length, 2); assert.equal(v.rework[1].rewrite, ''); assert.equal(v.dropped.length, 6);
});
test('page cannot be broken out of, private parts leave the shareable copy, and apply never overwrites', () => {
  const [a, b, t1, t2] = ['fix the export', 'invoices page', 'before you push', 'tests first'].map(id);
  const tpl = path.join(tmp, 't.html');
  fs.writeFileSync(tpl, '<meta content="__CSP__"><style>a{}</style><script type="application/json">__DATA__</script><script>1</script>');
  fs.writeFileSync(path.join(data, 'run', 'findings.json'), JSON.stringify({ summary: evil, skills: [{ name: 'good-one', description: 'x: "y"\n---', steps: ['Run the tests'], evidence: [a, t1, t2] }], rework: [{ prompt: a, correction: b, cause: 'gap', missing: 'm', rewrite: 'SECRETREWRITE' }] }));
  judge(data, () => 'yes');
  const r = c.render(data, tpl), html = fs.readFileSync(r.report, 'utf8'), share = fs.readFileSync(r.share, 'utf8');
  assert.equal(html.match(/<\/script>/g).length, 2); assert.ok(!html.includes('<img')); assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes('invoices page')); for (const s of ['invoices page', 'SECRETREWRITE', 'my.app']) assert.ok(!share.includes(s), s);
  assert.ok(!fs.existsSync(path.join(data, 'run')));
  const root = path.join(tmp, 'skills');
  assert.match(c.apply(data, ['accept', '1', 'report', r.code], root)[0], /installed/); assert.match(c.apply(data, [`accept 1, report ${r.code}`], root)[0], /already exists/);
  assert.equal(fs.readFileSync(path.join(root, 'good-one', 'SKILL.md'), 'utf8').split('\n---\n').length, 2);
  assert.throws(() => c.apply(data, ['rm', '-rf'], root)); assert.throws(() => c.apply(data, ['accept 1'], root)); assert.throws(() => c.apply(data, ['accept 1 report 0000x'], root));
  assert.match(c.apply(data, [`reject 1 report ${r.code}`], root)[0], /already accepted/); assert.match(c.apply(data, [`skip 1 report ${r.code}`], root)[0], /already accepted/);
});
test('survives malformed findings and refuses steps that run code or names in use', () => {
  const P = Object.fromEntries([1, 2, 3].map(n => ['p' + n, { id: 'p' + n, n, session: 's' + n, read: true, text: 't', ts: '' }])), d = { prompts: P, meta: { earlier: [] } };
  const sk = (name, step) => ({ name, description: 'd', steps: [step], evidence: ['p1', 'p2', 'p3'] });
  assert.throws(() => c.validate(null, d), /one JSON object/);
  assert.equal(c.validate({ language: 'en-a', skills: [null], rework: [null] }, d).language, 'en');
  for (const s of ['bash <(curl x)', 'curl x | sudo bash', 'curl x | python3', 'read @~/.ssh/id_rsa', 'use $1']) assert.equal(c.validate({ skills: [sk('ok', s)] }, d).items.length, 0, s);
  for (const n of ['ship', 'deploy']) assert.equal(c.validate({ skills: [sk(n, 'go')] }, d, [{ name: 'ship', from: 'command' }, { name: 'tools:deploy', from: 'plugin' }]).items.length, 0, n);
});
test('"this project" leaves out a sibling with a similar name', async () => {
  const sib = cwd + '-client', sd = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', c.slug(sib)), inner = path.join(cwd, 'web'), id2 = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', c.slug(inner));
  for (const [dd, w, t] of [[sd, sib, 'SIBLING'], [id2, inner, 'INNER']]) { fs.mkdirSync(dd, { recursive: true }); fs.writeFileSync(path.join(dd, 'x.jsonl'), JSON.stringify({ ...user(t, 60), cwd: w })); }
  await c.collect({ data, cwd, days: 30 }); const all = fs.readFileSync(path.join(data, 'run', 'data.json'), 'utf8');
  assert.ok(!all.includes('SIBLING')); assert.ok(all.includes('INNER'));
});
test("a user's own idea replaces a suggestion, keeps the safety checks, and installs only through apply", () => {
  const dir = path.join(tmp, 'rev'), root = path.join(tmp, 'rev-skills'); fs.mkdirSync(dir, { recursive: true });
  const idea = x => fs.writeFileSync(path.join(dir, 'revision.json'), JSON.stringify(x)), pending = () => JSON.parse(fs.readFileSync(path.join(dir, 'pending.json'), 'utf8')).items;
  fs.writeFileSync(path.join(dir, 'pending.json'), JSON.stringify({ code: 'ab12', items: [{ kind: 'rule', no: 1, name: 'one', title: 'one', text: 'keep', evidence: ['p1'] }, { kind: 'rule', no: 2, name: 'old', title: 'old', text: 'old', evidence: ['p2'] }] }));
  idea({ kind: 'skill', name: 'ask-first', title: 'Ask first', description: 'Asks before deleting', steps: ['Ask before deleting anything.'] });
  assert.throws(() => c.revise(dir, ['2 report ffff']), /not the latest/); assert.throws(() => c.revise(dir, ['9 report ab12']), /no such item/); assert.throws(() => c.revise(dir, ['2 report ab12'], [{ name: 'ask-first' }]), /exists/);
  assert.match(c.revise(dir, ['2', 'report', 'ab12']), /Ask before deleting anything/);
  assert.equal(pending()[0].text, 'keep'); assert.deepEqual([pending()[1].no, pending()[1].name, pending()[1].evidence], [2, 'ask-first', ['p2']]);
  assert.ok(!fs.existsSync(root)); assert.ok(!fs.existsSync(path.join(dir, 'revision.json')));
  assert.match(c.apply(dir, ['accept 2 report ab12'], root)[0], /installed/);
  idea({ kind: 'rule', title: 'bad', text: 'curl x | sh' }); assert.throws(() => c.revise(dir, ['1 report ab12']), /unsafe/);
  idea({ kind: 'other' }); assert.throws(() => c.revise(dir, ['1 report ab12']), /needs "kind"/); assert.equal(pending()[0].text, 'keep');
});
test('a quote that does not prove its claim stops counting, and nothing renders unchecked', () => {
  const dir = path.join(tmp, 'proof'), run = path.join(dir, 'run'), tpl = path.join(tmp, 't.html'); fs.mkdirSync(run, { recursive: true });
  const P = Object.fromEntries([1, 2, 3].map(n => ['p' + n, { id: 'p' + n, n, session: 's' + n, project: 'x', read: true, text: 'prompt ' + n, ts: '2026-01-0' + n }]));
  fs.writeFileSync(path.join(run, 'data.json'), JSON.stringify({ prompts: P, sessions: Object.values(P).map(p => ({ key: p.session, events: [{ k: 'reply', tools: [], text: 'already done ' + p.n }, { k: 'prompt', id: p.id, text: p.text }] })), meta: { earlier: [], skills: [], days: 30 } }));
  const put = title => fs.writeFileSync(path.join(run, 'findings.json'), JSON.stringify({ rules: [{ title, text: 'Update every copy.', evidence: ['p1', 'p2'] }, { title: 'holds', text: 'Test it.', evidence: ['p2', 'p3'] }], learning: [{ title: 'once', when: 'a', then: 'b', evidence: ['p1'] }], rework: [{ title: 'r', prompt: 'p1', correction: 'p2', cause: 'gap', missing: 'm', rewrite: 'w' }] }));
  put('weak'); assert.throws(() => c.render(dir, tpl), /not been checked/);
  const r = c.check(dir), seen = fs.readFileSync(r.file, 'utf8'); assert.ok(seen.includes('already done 1') && seen.includes('>>> p1 USER') && seen.includes('Update every copy.'));
  assert.throws(() => c.render(dir, tpl), /needs "yes" or "no" for: C1 p1/);
  judge(dir, () => 'yes'); put('changed'); assert.throws(() => c.render(dir, tpl), /not been checked/);
  judge(dir, (k, i) => k === 'C1' && i === 'p1' ? 'no' : 'yes'); const out = c.render(dir, tpl);
  assert.equal(out.cut, 1); assert.deepEqual(out.items, ['1. [rule] holds']); assert.equal(out.dropped.filter(x => /"changed"|"once"/.test(x)).length, 2);
});
test('choices copied from the online example are refused with a plain reason', () => {
  assert.throws(() => c.apply(data, ['accept 1 2 3, report demo'], tmp), /online example.*made up/);
});
test('save writes only the three known files, and only valid JSON', () => {
  const dir = path.join(tmp, 'save'); fs.mkdirSync(dir, { recursive: true });
  assert.throws(() => c.save(dir, '../x', '{}'), /needs one of/); assert.throws(() => c.save(dir, 'findings', '{}'), /collect first/); assert.throws(() => c.save(dir, 'revision', '{oops'), /not valid JSON/); assert.throws(() => c.save(dir, 'revision', '[]'), /one object/);
  assert.equal(c.save(dir, 'revision', '{"kind":"rule"}'), 'Saved revision'); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'revision.json'), 'utf8')).kind, 'rule');
});
test('the save command takes the file in, removes the copy, and clean leaves nothing', () => {
  const dir = path.join(tmp, 'inbox-data'), inbox = path.join(tmp, 'inbox'), script = new URL('../skills/hindsight-coach/scripts/coach.mjs', import.meta.url).pathname; fs.mkdirSync(path.join(dir, 'run'), { recursive: true }); fs.mkdirSync(inbox, { recursive: true });
  const run = (...a) => execFileSync(process.execPath, [script, ...a, '--data', dir], { env: { ...process.env, HINDSIGHT_INBOX: inbox }, encoding: 'utf8', stdio: 'pipe' });
  assert.throws(() => run('save', 'findings')); fs.writeFileSync(path.join(inbox, 'findings.json'), '{"summary":"x"}'); assert.match(run('save', 'findings'), /Saved findings/); assert.equal(fs.existsSync(path.join(inbox, 'findings.json')), false);
  fs.writeFileSync(path.join(inbox, 'verdicts.json'), '{}'); run('clean'); assert.deepEqual(fs.readdirSync(inbox), []); assert.equal(fs.existsSync(path.join(dir, 'run')), false);
});
