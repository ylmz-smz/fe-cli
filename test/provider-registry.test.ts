import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import fs from 'fs-extra';

const tsx = createRequire(import.meta.url).resolve('tsx');
const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const key = 'test-credential-do-not-print';
const posix = { skip: process.platform === 'win32' };

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-kit-providers-'));
  t.after(() => fs.remove(root));
  const home = path.join(root, 'home'),
    bin = path.join(root, 'bin'),
    project = path.join(root, 'app');
  for (const dir of [home, bin, project]) fs.ensureDirSync(dir);
  fs.writeJsonSync(path.join(project, 'package.json'), {
    dependencies: { react: '19' },
    packageManager: 'npm@10',
    scripts: { verify: 'node -e "console.log(42)"' },
  });
  fs.outputFileSync(path.join(project, 'src/App.jsx'), 'private code');
  const prefs = path.join(home, '.fe-kit/providers.json');
  const env = {
    ...process.env,
    PATH: bin + path.delimiter + process.env.PATH,
    HOME: home,
    USERPROFILE: home,
    FE_TEST_KEY: key,
    OPENCODE_CONFIG_CONTENT: '',
  };
  const run = async (args: string[], ok = true) => {
    const result = await promisify(execFile)(
      process.execPath,
      ['--import', tsx, cli, 'ai', ...args],
      { cwd: project, env, timeout: 18000 },
    ).then(
      ({ stdout, stderr }) => ({ stdout, stderr, code: 0 }),
      ({ stdout, stderr, code }) => ({ stdout, stderr, code }),
    );
    const output = result.stdout + result.stderr;
    assert.equal(output.includes(key), false, 'secret in output');
    assert.equal(result.code, ok ? 0 : 1, output);
    return output;
  };
  const register = (url: string) =>
    run([
      'providers',
      'add',
      'team',
      '--type',
      'gateway',
      '--base-url',
      url,
      '--api-key-env',
      'FE_TEST_KEY',
      '--model',
      'demo',
    ]);
  const invoke = async (flags: string[] = [], ok = true) =>
    JSON.parse(await run(['run', '修复按钮', '--yes', '--json', ...flags], ok));
  return { run, register, invoke, env, home, project, bin, prefs };
}

async function serve(t: TestContext, handler: RequestListener) {
  const server = createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return 'http://127.0.0.1:' + address.port + '/v1';
}

test(
  'device registry preserves preferences and runs registered ACP commands with literal arguments',
  posix,
  async (t) => {
    const { run, home, bin, project, prefs, invoke } = fixture(t);
    fs.outputJsonSync(prefs, { defaultProvider: 'qoder', extra: true });
    const program = path.join(bin, 'local-agent');
    fs.copyFileSync(fileURLToPath(new URL('./fixtures/acp-agent.stub', import.meta.url)), program);
    fs.chmodSync(program, 0o755);
    const add = [
      'providers',
      'register',
      'dev',
      '--type',
      'acp',
      '--command',
      program,
      '--arg=--acp',
    ];
    await run([...add, '--dry-run']);
    assert.equal(fs.readJsonSync(prefs).providers, undefined);
    await run(add);
    assert.equal(fs.statSync(prefs).mode & 0o777, 0o600);
    assert.equal(fs.readJsonSync(prefs).defaultProvider, 'qoder');
    assert.match(await run(add, false), /already registered/);
    const list = JSON.parse(await run(['providers', 'list', '--json']));
    assert.equal(list.providers.find((p: { id: string }) => p.id === 'dev').file, program);
    assert.equal(fs.existsSync(path.join(home, 'started')), false);
    await run(['providers', 'use', 'dev']);
    assert.equal((await invoke()).output, 'hello world');
    await run(['providers', 'remove', 'dev', '--dry-run']);
    assert.equal(fs.readJsonSync(prefs).defaultProvider, 'dev');
    await run(['providers', 'unregister', 'dev']);
    assert.deepEqual(fs.readJsonSync(prefs), { extra: true });
    assert.equal(fs.existsSync(path.join(project, '.fe-kit')), false);
  },
);

test('registry rejects invalid settings, built-in collisions and damaged files without replacing them', async (t) => {
  const { run, prefs } = fixture(t);
  for (const url of [
    'http://example.org/v1',
    'https://user:bad@example.org/v1',
    'https://example.org/v1?key=abc',
    'https://example.org/v1/chat/completions',
  ])
    await run(
      [
        'providers',
        'add',
        'bad',
        '--type',
        'gateway',
        '--base-url',
        url,
        '--model',
        'demo',
        '--no-auth',
      ],
      false,
    );
  for (const id of ['none', 'opencode', '../bad'])
    await run(['providers', 'add', id, '--type', 'acp', '--command', 'agent'], false);
  await run(['providers', 'add', 'bad', '--type', 'acp', '--command', './local'], false);
  await run(
    [
      'providers',
      'add',
      'bad',
      '--type',
      'gateway',
      '--base-url',
      'https://example.org',
      '--model',
      'demo',
      '--api-key-env',
      key,
    ],
    false,
  );
  assert.ok(!fs.existsSync(prefs));
  fs.outputJsonSync(prefs, { providers: [{ type: 'gateway', apiKey: key }] });
  const saved = fs.readFileSync(prefs);
  await run(['providers', 'use', 'none'], false);
  assert.deepEqual(fs.readFileSync(prefs), saved);
});

test('gateway scans are offline, test checks models, and direct runs only send the previewed prompt', async (t) => {
  const { run, env, project, prefs, register, invoke } = fixture(t);
  const calls: string[] = [];
  let body = '';
  const url = await serve(t, async (req, res) => {
    assert.equal(req.headers.authorization, 'Bearer ' + key);
    calls.push(req.method + ' ' + req.url);
    if (req.method === 'GET')
      return res.end(JSON.stringify({ data: [{ id: 'demo' }, { id: 'org/other' }] }));
    for await (const chunk of req) body += chunk;
    res.end(
      JSON.stringify({ choices: [{ message: { content: '建议 ' + key }, finish_reason: 'stop' }] }),
    );
  });
  await register(url + '/');
  await run(['providers', 'use', 'team']);
  assert.ok(!fs.readFileSync(prefs, 'utf8').includes(key));
  const flags = ['--model', 'org/other'];
  const plan = await invoke([...flags, '--dry-run']);
  assert.equal(plan.mode, 'gateway');
  assert.equal(plan.provider, 'team');
  assert.equal(plan.skill, 'fix-bug');
  assert.doesNotMatch(plan.prompt, /private code/);
  assert.match((await invoke(['--review'], false)).error, /text only/);
  assert.match(await run(['run', 'task', '--json'], false), /--yes/);
  env.FE_TEST_KEY = '';
  assert.match(await run(['doctor', '--json'], false), /FE_TEST_KEY/);
  assert.match(await run(['providers', 'list', '--json']), /missing-key/);
  assert.match((await invoke([], false)).error, /FE_TEST_KEY/);
  env.FE_TEST_KEY = key;
  assert.deepEqual(calls, []);
  assert.equal(
    JSON.parse(await run(['providers', 'test', 'team', '--json'])).providers[0].status,
    'listed',
  );
  assert.deepEqual(JSON.parse(await run(['providers', 'models', 'team', '--json'])).models, [
    'demo',
    'org/other',
  ]);
  const result = await invoke(flags);
  assert.equal(result.output, '建议 [redacted]');
  assert.equal(result.check, null);
  assert.deepEqual(calls, ['GET /v1/models', 'GET /v1/models', 'POST /v1/chat/completions']);
  assert.deepEqual(JSON.parse(body), {
    model: 'org/other',
    stream: false,
    messages: [{ role: 'user', content: plan.prompt }],
  });
  assert.equal(fs.readJsonSync(prefs).providers[0].model, 'demo');
  assert.deepEqual(fs.readdirSync(project).sort(), ['package.json', 'src']);
});

test('gateway rejects redirects, HTTP errors, malformed or incomplete responses and timeouts', async (t) => {
  const { run, register, invoke } = fixture(t);
  const cases = ['redirect', '401', '429', 'invalid', 'incomplete', 'timeout'];
  const url = await serve(t, (req, res) => {
    assert.equal(req.url, '/v1/chat/completions');
    const next = cases.shift();
    if (next === 'redirect') res.writeHead(307, { Location: '/other' });
    if (next === '401' || next === '429') res.writeHead(Number(next));
    if (next === 'timeout') return;
    if (next === 'incomplete')
      return res.end(
        JSON.stringify({ choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] }),
      );
    res.end(key);
  });
  await register(url);
  await run(['providers', 'use', 'team']);
  for (const pattern of [/redirect/, /401/, /429/, /JSON/, /incomplete/, /timed out/])
    assert.match((await invoke(['--timeout', '1'], false)).error, pattern);
  assert.equal(cases.length, 0);
});

test(
  'OpenCode bridge checks selected model before sending a task and supports normal ACP checks',
  posix,
  async (t) => {
    const { run, home, bin, register, invoke } = fixture(t);
    const program = path.join(bin, 'opencode');
    const stub = fs
      .readFileSync(fileURLToPath(new URL('./fixtures/acp-agent.stub', import.meta.url)), 'utf8')
      .replace("process.argv[2], '--acp'", "process.argv[2], 'acp'")
      .replace(
        "marker('started', process.cwd());",
        "marker('started', process.env.OPENCODE_CONFIG_CONTENT);",
      );
    fs.writeFileSync(program, stub, { mode: 0o755 });
    await register('https://example.invalid/v1');
    await run(['providers', 'use', 'team']);
    const flags = ['--agent', 'opencode', '--verify'];
    assert.match((await invoke(flags, false)).error, /Task withheld/);
    assert.ok(!fs.existsSync(path.join(home, 'prompt')));
    const config = fs.readFileSync(path.join(home, 'started'), 'utf8');
    assert.equal(config.includes(key), false);
    assert.equal(JSON.parse(config).provider['fekit-team'].options.apiKey, '{env:FE_TEST_KEY}');
    fs.writeFileSync(
      program,
      stub.replace(
        'result: { sessionId }',
        "result: { sessionId, _meta:{opencode:{modelId:'fekit-team/demo'}} }",
      ),
    );
    const result = await invoke(flags);
    assert.equal(result.check.exitCode, 0);
    assert.equal(result.mode, 'acp');
    assert.equal(result.output, 'hello world');
    const silent = fs
      .readFileSync(program, 'utf8')
      .replace("chunk('hello ');", '')
      .replace("chunk('world');", '');
    fs.writeFileSync(program, silent);
    const failed = await invoke([...flags, '--repair'], false);
    assert.match(failed.error, /no gateway reply/);
    assert.equal(failed.attempts.length, 1);
    assert.equal(failed.check, null);
  },
);
