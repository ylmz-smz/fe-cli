import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { planAcceptance, withAcceptance } from '../src/core/acceptance.js';
import fs from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { runApprovedPatch } from '../src/commands/apply-patch.js';
import { analyzeProject } from '../src/core/analyze-project.js';
import { startPatch } from '../src/core/patch-apply.js';
import { selectSources } from '../src/core/patch-source.js';
import { prepareRollback } from '../src/core/run-review.js';
import { planCheck } from '../src/core/run-report.js';

const file = 'src/Button.tsx';
const other = 'src/other.ts';
const original = '// dirty work\r\nconst busy = false;\r\n// private neighbor\r\n';
function fixture(t: TestContext) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-kit-apply-'));
  const root = path.join(tmp, 'app');
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home);
  t.mock.method(os, 'homedir', () => home);
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const at = (name: string) => path.join(root, name);
  const write = (name: string, content: string) => fs.writeFileSync(at(name), content);
  const read = (name: string) => fs.readFileSync(at(name), 'utf8');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  fs.mkdirSync(at('src'), { recursive: true });
  write(
    'package.json',
    JSON.stringify({
      dependencies: { react: '19' },
      packageManager: 'npm@10',
      scripts: { verify: 'node verify.cjs' },
    }),
  );
  write(
    'verify.cjs',
    String.raw`
    const fs=require('node:fs');
    fs.appendFileSync('checked','x');
    if(!fs.readFileSync('src/Button.tsx','utf8').includes('busy = true')){
      console.error('Error: busy guard missing');
      console.error('error: token=never-forward');
      process.exit(1);
    }
  `,
  );
  write(file, '// staged');
  git('init', '-q');
  git('add', '.');
  write(file, original);
  write(other, 'untracked\n');
  const select = () => selectSources(root, [file + ':2-2', other]);
  const begin = () => startPatch(root, select());
  return { root, home, git, read, write, at, select, begin };
}

test('preflight checks every target, mode, Git HEAD, index and package boundary before any write', (t) => {
  const { begin, git, write, read, root, at } = fixture(t);
  const replacement = new Map([
    [file, 'const busy = true;\n'],
    [other, 'changed\n'],
  ]);
  let workspace = begin();
  write(other, 'concurrent\n');
  assert.throws(() => workspace.apply(replacement), /changed/);
  assert.equal(read(file), original);
  workspace = begin();
  git('add', other);
  assert.throws(() => workspace.apply(replacement), /index/);
  workspace = begin();
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=test@example.org',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'baseline',
  );
  assert.throws(() => workspace.apply(replacement), /HEAD/);
  if (process.platform !== 'win32') {
    workspace = begin();
    fs.chmodSync(at(file), 0o700);
    assert.throws(() => workspace.apply(replacement), /changed/);
  }
  workspace = begin();
  write('src/package.json', '{}');
  assert.throws(() => workspace.apply(replacement), /unsafe/);
  assert.equal(read(file), original);
  assert.deepEqual(workspace.report().files, []);
  fs.renameSync(at('.git'), path.join(root, 'oldgit'));
  fs.unlinkSync(at('src/package.json'));
  assert.throws(() => begin(), /Git/);
});

test('second rename failure reports only actual writes and allows a guarded partial rollback', (t) => {
  const { root, begin, read, at, write } = fixture(t);
  const workspace = begin();
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from: string, to: string) => {
    if (to === at(other)) throw new Error('injected second rename failure');
    rename(from, to);
  });
  assert.throws(
    () =>
      workspace.apply(
        new Map([
          [file, 'const busy = true;\n'],
          [other, 'changed\n'],
        ]),
      ),
    /second rename/,
  );
  const { files, rollbackId } = workspace.report();
  assert.deepEqual(files, [file]);
  assert.ok(rollbackId);
  assert.equal(read(file), original.replace('false', 'true'));
  assert.equal(read(other), 'untracked\n');
  assert.equal(fs.readdirSync(at('src')).length, 2);
  const recovery = prepareRollback(root, rollbackId);
  assert.deepEqual(recovery.files, [file]);
  write(other, 'independent edit');
  recovery.apply();
  assert.equal(read(file), original);
  assert.equal(read(other), 'independent edit');
});

test('multi-file rollback checks for concurrent edits after preview and preserves dirty and untracked work', (t) => {
  const { root, begin, read, write, git } = fixture(t);
  const stage = git('ls-files', '--stage');
  const workspace = begin();
  workspace.apply(
    new Map([
      [file, 'const busy = true;\n'],
      [other, 'changed\n'],
    ]),
  );
  const id = workspace.report().rollbackId!;
  const restore = prepareRollback(root, id);
  write(other, 'newer');
  assert.throws(() => restore.apply(), /changed/);
  assert.equal(read(file), original.replace('false', 'true'));
  write(other, 'changed\n');
  restore.apply();
  assert.equal(read(file), original);
  assert.equal(read(other), 'untracked\n');
  assert.deepEqual(git('ls-files', '--stage'), stage);
});

async function session(t: TestContext) {
  const app = fixture(t);
  const { root } = app;
  const messages: string[] = [];
  const logs: string[] = [];
  const questions: string[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    messages.push(JSON.parse(body).messages[0].content);
    const edit =
      messages.length === 1
        ? { before: 'const busy = false;', after: '// guard\nconst busy = null;' }
        : { before: 'busy = null', after: 'busy = true' };
    const content = JSON.stringify({ edits: [{ file, ...edit, reason: 'guard' }] });
    res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const project = await analyzeProject(root);
  const options = {
    root,
    selection: selectSources(root, [file + ':2-2']),
    basePrompt: 'fix button',
    gateway: {
      id: 'test',
      type: 'gateway' as const,
      model: 'coder',
      apiKeyEnv: null,
      baseUrl: 'http://127.0.0.1:' + address.port,
    },
    check: planCheck(root, project, 'auto'),
    retries: 1,
    signal: AbortSignal.timeout(20000),
    log: (line: string) => logs.push(line),
  };
  const run = (
    choices: boolean[],
    overrides: Partial<Parameters<typeof runApprovedPatch>[0]> = {},
  ) =>
    runApprovedPatch({
      ...options,
      confirm: async (question: string) => {
        questions.push(question);
        return choices.shift() ?? false;
      },
      ...overrides,
    });
  const rollback = () => {
    const id = logs.join('\n').match(/ai rollback ([a-f0-9]{32})/)?.[1];
    assert.ok(id);
    return prepareRollback(root, id);
  };
  return { ...app, messages, questions, logs, run, rollback };
}

test('declining transmission or write creates no record, check, or workspace changes', async (t) => {
  const { run, messages, logs, read, at, home } = await session(t);
  await run([false]);
  assert.equal(messages.length, 0);
  await run([true, false]);
  assert.equal(messages.length, 1);
  assert.match(logs.join('\n'), /\+const busy = null/);
  assert.equal(read(file), original);
  assert.ok(!fs.existsSync(at('checked')));
  assert.ok(!fs.existsSync(path.join(home, '.fe-kit')));
});

test('verification fails, repair resends only the adjusted snippet, then rechecks and rolls back both rounds', async (t) => {
  const { run, questions, messages, logs, read, rollback } = await session(t);
  await run([true, true, true, true]);
  assert.deepEqual(
    questions.map((q) => q.split(' ')[0]),
    ['Send', 'Apply', 'Send', 'Apply'],
  );
  assert.equal(messages.length, 2);
  assert.match(messages[1], /Error: busy guard missing/);
  assert.match(messages[1], /guard\\nconst busy = null/);
  assert.doesNotMatch(messages.join('\n'), /private neighbor|dirty work|never-forward/);
  assert.equal(read('checked'), 'xx');
  assert.equal(
    read(file),
    original.replace('const busy = false;', '// guard\r\nconst busy = true;'),
  );
  assert.match(logs.join('\n'), /Verification: passed/);
  rollback().apply();
  assert.equal(read(file), original);
  assert.equal(read('checked'), 'xx');
});

test('declining a repair keeps the first applied patch with failed status and recovery', async (t) => {
  const { run, read, logs, rollback } = await session(t);
  await assert.rejects(run([true, true, true, false]), /still failed/);
  assert.equal(read('checked'), 'x');
  assert.match(read(file), /busy = null/);
  assert.match(logs.join('\n'), /Verification: failed/);
  rollback().apply();
  assert.equal(read(file), original);
});

test('write without verification reports not run, never starts repairs', async (t) => {
  const { run, logs, at, messages } = await session(t);
  await run([true, true], { check: undefined, retries: 0 });
  assert.match(logs.join('\n'), /Verification: not run/);
  assert.equal(messages.length, 1);
  assert.ok(!fs.existsSync(at('checked')));
});

test('manifest drift during authorization prevents both apply and verify', async (t) => {
  const { run, read, at, write } = await session(t);
  await assert.rejects(
    run([], {
      confirm: async (q) => {
        if (q.startsWith('Apply')) write('package.json', '{}');
        return true;
      },
    }),
    /package.json changed/,
  );
  assert.equal(read(file), original);
  assert.ok(!fs.existsSync(at('checked')));
});

test('verification failure without repair returns an error and leaves recovery available', async (t) => {
  const { run, messages, logs, rollback, read } = await session(t);
  await assert.rejects(run([true, true], { retries: 0 }), /Verification failed/);
  assert.equal(messages.length, 1);
  assert.match(logs.join('\n'), /Verification: failed/);
  rollback().apply();
  assert.equal(read(file), original);
});

test('a script touching approved source stops repairs and disables unsafe restore', async (t) => {
  const { run, write, read, messages, logs, rollback } = await session(t);
  write(
    'verify.cjs',
    "require('fs').writeFileSync('src/Button.tsx','external edits');process.exit(1)",
  );
  await assert.rejects(run([true, true, true, true]), /File changed/);
  assert.equal(messages.length, 1);
  assert.match(logs.join('\n'), /Verification: incomplete/);
  assert.throws(() => rollback(), /File changed/);
  assert.equal(read(file), 'external edits');
});

test('a blocked recovery directory prevents the first write', (t) => {
  const { begin, home, read } = fixture(t);
  fs.writeFileSync(path.join(home, '.fe-kit'), 'blocked');
  const workspace = begin();
  assert.throws(() => workspace.apply(new Map([[file, 'const busy = true;\n']])), /storage/);
  assert.equal(read(file), original);
  assert.equal(workspace.report().rollbackId, null);
});

test(
  'gateway acceptance runs before transmission, repairs a failing component and protects the test case',
  { skip: process.platform === 'win32' },
  async (t) => {
    const { root, run, messages, write, read, questions, at, rollback } = await session(t);
    const fileName = 'tests/orders.test.ts';
    fs.mkdirSync(at('tests'));
    write(fileName, 'protected test');
    const pkg = JSON.parse(read('package.json'));
    pkg.scripts.test = 'vitest run';
    write('package.json', JSON.stringify(pkg));
    fs.mkdirSync(at('node_modules/.bin'), { recursive: true });
    const bin = at('node_modules/.bin/vitest');
    fs.copyFileSync(
      fileURLToPath(new URL('./fixtures/acceptance-runner.stub', import.meta.url)),
      bin,
    );
    fs.chmodSync(bin, 0o755);
    const acceptance = planAcceptance(root, await analyzeProject(root), {
      component: fileName,
      scenario: 'pagination',
    })!;
    const check = withAcceptance(undefined, acceptance);
    await run([false], { acceptance, check });
    assert.equal(messages.length, 0);
    assert.equal(acceptance.report.rounds.length, 0);
    await run([true, true, true, true, true], { acceptance, check });
    assert.match(questions[1], /baseline/);
    assert.equal(acceptance.report.regression, 'failed-to-passed');
    assert.deepEqual(
      acceptance.report.rounds.map((r) => r.status),
      ['failed', 'failed', 'passed'],
    );
    assert.doesNotMatch(
      messages.join(' '),
      /private-assertion|private-console|secret.png|protected test/,
    );
    rollback().apply();
    write(fileName, 'weakened');
    const changed = await acceptance.run('after', new AbortController().signal, () => {});
    assert.equal(changed.status, 'pending');
    assert.equal(changed.results[0].reason, 'Test file changed');
  },
);
