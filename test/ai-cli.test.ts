import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test, { type TestContext } from 'node:test';
import fs from 'fs-extra';
import { runSession } from '../src/providers/session.js';
import { probeAcp } from '../src/providers/probe.js';
import { analyzeProject, ruleContext } from '../src/core/analyze-project.js';
import { loadRuleSources } from '../src/core/rule-writers.js';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const tsx = createRequire(import.meta.url).resolve('tsx');

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-kit-ai-'));
  t.after(() => fs.remove(root));
  const home = path.join(root, 'home');
  const project = path.join(root, 'project');
  const bin = path.join(root, 'bin');
  for (const dir of [home, project, bin]) fs.ensureDirSync(dir);
  function run(args: string[], ok = true) {
    const result = spawnSync(process.execPath, ['--import', tsx, cli, ...args], {
      cwd: project,
      encoding: 'utf8',
      timeout: 15000,
      env: {
        ...process.env,
        PATH: bin + path.delimiter + process.env.PATH,
        HOME: home,
        EXA_API_KEY: '',
      },
    });
    assert.equal(result.status, ok ? 0 : 1, result.stderr + result.stdout);
    return result.stdout + result.stderr;
  }
  return { home, project, bin, run };
}

test('plain scaffold, later AI opt-in, and static diagnostics', (t) => {
  const { project, run } = fixture(t);
  run([
    'init',
    '--project-name',
    'plain',
    '--project-path',
    '.',
    '--framework',
    'vue',
    '--no-ai',
    '--yes',
    '--install',
    'false',
  ]);
  for (const file of [
    '.qoder',
    '.mcp.json',
    'AGENTS.md',
    '.github/copilot-instructions.md',
    'docs/bootstrap/project-bootstrap.prompt.md',
    '.fe-kit/skills.json',
    '.fe-kit/context.md',
  ]) {
    assert.equal(fs.existsSync(path.join(project, file)), false, file);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(project, 'src/App.vue'), 'utf8'), /AGENTS.md/);
  run(['enhance', '--yes']);
  assert.equal(fs.existsSync(path.join(project, '.qoder')), false);
  run(['ai', 'init', '--yes', '--dry-run']);
  assert.equal(fs.existsSync(path.join(project, '.qoder')), false);
  run(['ai', 'init', '--yes']);
  assert.deepEqual(JSON.parse(run(['ai', 'doctor', '--json'])).issues, []);
  const tools = path.join(project, '.fe-kit/tools.json');
  const saved = fs.readFileSync(tools);
  fs.removeSync(tools);
  assert.match(run(['ai', 'doctor', '--json'], false), /tools.json/);
  fs.writeFileSync(tools, saved);
  fs.removeSync(path.join(project, '.qoder/skills/vue-best-practices/SKILL.md'));
  assert.match(run(['ai', 'doctor', '--json'], false), /vue-best-practices/);
  assert.match(run(['ai', 'init', '--yes'], false), /Incomplete skill/);
  fs.writeFileSync(path.join(project, '.fe-kit/skills.json'), '{');
  const report = JSON.parse(run(['ai', 'doctor', '--json'], false));
  assert.match(report.issues[0], /Invalid JSON.*skills.json/);
});

test('AI-only preserves project files, custom instructions and existing rules', (t) => {
  const { project, run } = fixture(t);
  const files = {
    'package.json': JSON.stringify({
      dependencies: { react: '19', antd: '5', typescript: '5', axios: '1' },
    }),
    'AGENTS.md': 'team',
    'eslint.config.mjs': 'custom lint',
    '.editorconfig': 'custom tabs',
    '.prettierrc.json': '{}',
    '.cursor/rules/react-hooks.mdc': 'team rules',
    '.vscode/extensions.json': '{"unwantedRecommendations":["example"]}',
  };
  for (const [file, content] of Object.entries(files))
    fs.outputFileSync(path.join(project, file), content);
  const info = JSON.parse(run(['ai', 'analyze', '--json']));
  assert.deepEqual(info.uiLibraries, ['antd']);
  assert.deepEqual(info.http, ['axios']);
  for (const command of [
    ['ai', 'init'],
    ['enhance', '--ai-only'],
  ]) {
    run([
      ...command,
      '--dev-tools',
      'cursor,vscode,qoder,codebuddy-cn',
      '--skills',
      'app-ui-design',
      '--yes',
    ]);
  }
  for (const [file, content] of Object.entries(files))
    assert.equal(fs.readFileSync(path.join(project, file), 'utf8'), content);
  const skills = fs.readJsonSync(path.join(project, '.fe-kit/skills.json'));
  assert.deepEqual(skills.enabled[0].targets, ['cursor', 'vscode', 'qoder', 'codebuddy-cn']);
  for (const editor of ['.github', '.cursor', '.qoder', '.codebuddy']) {
    const skill = path.join(project, editor, 'skills/app-ui-design');
    assert.ok(fs.existsSync(path.join(skill, 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(skill, 'references/rules.md')));
  }
  assert.deepEqual(JSON.parse(run(['ai', 'doctor', '--json'])).issues, []);
});

test('invalid options and MCP preflight fail before any writes', (t) => {
  const { project, run } = fixture(t);
  fs.writeJsonSync(path.join(project, 'package.json'), { dependencies: { vue: '3' } });
  assert.match(run(['enhance', '--no-ai', '--skills', 'playwright', '--yes'], false), /--no-ai/);
  assert.match(run(['enhance', '--yes', '--mcp-servers', 'exa-search'], false), /EXA_API_KEY/);
  assert.deepEqual(fs.readdirSync(project), ['package.json']);
  assert.match(
    run(['init', '--project-name', 'demo', '--yes', '--mcp-servers', 'exa-search'], false),
    /EXA_API_KEY/,
  );
  assert.deepEqual(fs.readdirSync(project), ['package.json']);
});

test(
  'AI preflight rejects linked skill paths before writing project files',
  { skip: process.platform === 'win32' },
  (t) => {
    const { home, project, run } = fixture(t);
    fs.writeJsonSync(path.join(project, 'package.json'), { dependencies: { react: '19' } });
    fs.ensureDirSync(path.join(project, '.github'));
    fs.symlinkSync(home, path.join(project, '.github/skills'));
    assert.match(
      run(['ai', 'init', '--dev-tools', 'cursor,vscode', '--yes'], false),
      /symbolic link/,
    );
    assert.deepEqual(fs.readdirSync(home), []);
    assert.deepEqual(fs.readdirSync(project).sort(), ['.github', 'package.json']);
  },
);

test('legacy Vue and Next pages projects avoid incompatible rules', async (t) => {
  const { project } = fixture(t);
  const file = path.join(project, 'package.json');
  fs.writeJsonSync(file, { dependencies: { vue: '^2.6.14' } });
  const vue = await analyzeProject(project);
  assert.equal(vue.vue2, true);
  assert.equal((await loadRuleSources(vue.framework, ruleContext(vue))).length, 0);
  fs.writeJsonSync(file, { dependencies: { next: '15', react: '19' } });
  fs.ensureDirSync(path.join(project, 'pages'));
  const next = await analyzeProject(project);
  assert.equal(next.router, 'next-pages-router');
  assert.ok(
    (await loadRuleSources(next.framework, ruleContext(next))).every((r) => r.category !== 'next'),
  );
});

test(
  'scan never executes candidates, opt-in handshake saves only device preference',
  { skip: process.platform === 'win32' },
  (t) => {
    const { project, bin, home, run } = fixture(t);
    const exe = path.join(bin, 'qoder');
    const marker = path.join(bin, 'started');
    const config = path.join(home, '.fe-kit/providers.json');
    fs.writeFileSync(
      exe,
      `#!/usr/bin/env node
    require('fs').writeFileSync(${JSON.stringify(marker)}, 'started');
    process.stdin.once('data', line => {
      const request = JSON.parse(line);
      if (request.method !== 'initialize' || process.argv[2] !== '--acp' ||
        request.params.clientCapabilities.terminal || process.env.EXA_API_KEY !== undefined) process.exit(2);
      console.log('banner');
      console.log(JSON.stringify({jsonrpc:'2.0',id:1,result:{protocolVersion:1,agentCapabilities:{loadSession:true}}}));
    });`,
      { mode: 0o755 },
    );
    const list = JSON.parse(run(['ai', 'providers', 'scan', '--json']));
    assert.equal(list.providers.find((p: { id: string }) => p.id === 'qoder').status, 'installed');
    run(['ai', 'providers', 'test', ''], false);
    run(['ai', 'providers', 'use', 'qoder', '--dry-run']);
    assert.ok(!fs.existsSync(marker) && !fs.existsSync(config));
    run(['ai', 'providers', 'use', 'qoder']);
    assert.deepEqual(fs.readJsonSync(config), { defaultProvider: 'qoder' });
    assert.ok(fs.existsSync(marker));
    fs.writeFileSync(exe, '#!/usr/bin/env node\nprocess.exit(1)');
    run(['ai', 'providers', 'use', 'qoder'], false);
    assert.equal(fs.readJsonSync(config).defaultProvider, 'qoder');
    run(['ai', 'providers', 'use', 'none']);
    assert.deepEqual(fs.readJsonSync(config), {});
    assert.deepEqual(fs.readdirSync(project), []);
    fs.writeJsonSync(path.join(project, 'package.json'), { dependencies: { vue: '3' } });
    const args = ['ai', 'init', '--dev-tools', 'cursor', '--provider', 'qoder', '--yes'];
    run(args, false);
    assert.deepEqual(fs.readdirSync(project), ['package.json']);
    fs.writeFileSync(
      exe,
      `#!/usr/bin/env node
      process.stdin.once('data', () => console.log(JSON.stringify({
        jsonrpc: '2.0', id: 1, result: {protocolVersion: 1, agentCapabilities: {}}
      }))); `,
    );
    run(args);
    assert.deepEqual(fs.readJsonSync(config), { defaultProvider: 'qoder' });
    assert.ok(fs.existsSync(path.join(project, '.cursor/rules')));
    assert.ok(!fs.existsSync(path.join(project, '.qoder')));
    assert.ok(!fs.existsSync(path.join(project, '.fe-kit/providers.json')));
  },
);

test('ACP rejects incompatible agents and times out a stalled process', async () => {
  const response = JSON.stringify({ jsonrpc: '2.0', id: 1, result: { protocolVersion: 9 } });
  const wrong = await probeAcp(process.execPath, [
    '-e',
    'console.log(' + JSON.stringify(response) + ')',
  ]);
  assert.equal(wrong.status, 'unsupported');
  const stalled = await probeAcp(process.execPath, ['-e', 'setInterval(()=>{},1000)'], 200);
  assert.equal(stalled.status, 'timeout');
});
test('project map reflects actual source paths, excludes file contents and protects edits', (t) => {
  const { project, home, run } = fixture(t);
  fs.writeJsonSync(path.join(project, 'package.json'), {
    packageManager: 'pnpm@9.0.0',
    dependencies: {
      react: '19',
      'react-router-dom': '7',
      zustand: '5',
      antd: '5',
      axios: '1',
      '@tanstack/react-query': '5',
      'react-hook-form': '7',
    },
    devDependencies: { vitest: '3', '@playwright/test': '1' },
    scripts: {
      'test:unit': 'node -e "throw new Error()"',
      'test:e2e': 'private-value',
      verify: 'private-value',
    },
  });
  for (const file of [
    'src/main.jsx',
    'src/routes.jsx',
    'src/store/orders.js',
    'src/utils/request.js',
    'src/views/orders/List.jsx',
    'src/components/Amount.jsx',
    'vite.config.js',
    'src/styles/theme.scss',
    '.env',
    'src/views/.private.jsx',
  ]) {
    fs.outputFileSync(path.join(project, file), 'private-value');
  }
  if (process.platform !== 'win32') {
    fs.outputFileSync(path.join(home, 'External.jsx'), 'private-value');
    fs.symlinkSync(home, path.join(project, 'src/views/external'));
    fs.symlinkSync(home, path.join(project, 'src/api'));
  }
  const raw = run(['ai', 'analyze', '--json']);
  assert.doesNotMatch(raw, /private-value|External|\.private/);
  const facts = JSON.parse(raw);
  assert.deepEqual(facts.entrypoints, ['src/main.jsx']);
  assert.deepEqual(facts.examples.pages, ['src/views/orders/List.jsx']);
  assert.deepEqual(facts.requestFiles, ['src/utils/request.js']);
  assert.deepEqual(facts.forms, ['react-hook-form']);
  assert.deepEqual(facts.data, ['@tanstack/react-query']);
  assert.deepEqual(facts.configs, ['vite.config.js']);
  assert.deepEqual(facts.testing, ['vitest', '@playwright/test']);
  assert.ok(
    facts.recommendations.find((entry: { id: string }) => entry.id === 'implement-feature'),
  );
  const before = run(['ai', 'context']);
  assert.match(before, /pnpm run test:unit/);
  assert.doesNotMatch(before, /private-value|External|\.private|pnpm run build/);
  assert.ok(!fs.existsSync(path.join(project, '.fe-kit')));
  run(['ai', 'init', '--dev-tools', 'qoder,claude-code', '--yes', '--dry-run']);
  assert.ok(!fs.existsSync(path.join(project, '.fe-kit')));
  run(['ai', 'init', '--dev-tools', 'qoder,claude-code', '--yes']);
  for (const editor of ['.qoder', '.claude']) {
    assert.ok(fs.existsSync(path.join(project, editor, 'skills/implement-feature/SKILL.md')));
    assert.ok(fs.existsSync(path.join(project, editor, 'skills/e2e-testing/SKILL.md')));
    const routes = fs.readFileSync(
      path.join(project, editor, 'rules/react-router-conventions.md'),
      'utf8',
    );
    assert.match(routes, /src\/routes\.jsx/);
    assert.doesNotMatch(routes, /src\/router|\{\{/);
    const store = fs.readFileSync(
      path.join(project, editor, 'rules/zustand-conventions.md'),
      'utf8',
    );
    assert.match(store, /src\/store\//);
  }
  const map = path.join(project, '.fe-kit/context.md');
  const saved = fs.readFileSync(map, 'utf8');
  assert.ok(saved.endsWith(before));
  assert.equal(JSON.parse(run(['ai', 'doctor', '--json'])).context, 'current');
  fs.outputFileSync(path.join(project, 'src/components/Field.jsx'), '');
  assert.equal(JSON.parse(run(['ai', 'doctor', '--json'], false)).context, 'stale');
  run(['ai', 'context', '--write']);
  const updated = fs.readFileSync(map, 'utf8');
  assert.match(updated, /Field\.jsx/);
  run(['ai', 'context', '--write']);
  assert.equal(fs.readFileSync(map, 'utf8'), updated);
  fs.appendFileSync(map, 'team note');
  run(['ai', 'context', '--write'], false);
  run(['ai', 'init', '--yes']);
  assert.equal(fs.readFileSync(map, 'utf8'), updated + 'team note');
});

test('workflow recommendations are read-only and explicit installation keeps exact selections', (t) => {
  const { project, run } = fixture(t);
  const task = ['ai', 'skills', '--task', '修复用户列表重复提交并补回归测试', '--json'];
  const listing = JSON.parse(run(task));
  assert.equal(listing.workflow, 'fix-bug');
  assert.deepEqual(fs.readdirSync(project), []);
  fs.writeJsonSync(path.join(project, 'package.json'), {
    dependencies: { next: '15', react: '19' },
  });
  fs.outputFileSync(path.join(project, 'src/app/page.tsx'), '');
  fs.outputFileSync(path.join(project, 'pages/legacy.tsx'), '');
  fs.outputFileSync(path.join(project, 'pnpm-lock.yaml'), '');
  fs.outputFileSync(path.join(project, 'yarn.lock'), '');
  const facts = JSON.parse(run(['ai', 'analyze', '--json']));
  assert.equal(facts.router, 'next-mixed');
  assert.equal(facts.packageManager, undefined);
  run(['ai', 'init', '--skills', 'fix-bug,review-diff', '--yes']);
  run(['ai', 'init', '--yes']);
  const skills = JSON.parse(run(task)).skills;
  assert.deepEqual(
    skills.filter((s: { selected: boolean }) => s.selected).map((s: { id: string }) => s.id),
    ['fix-bug', 'review-diff'],
  );
  assert.deepEqual(fs.readdirSync(path.join(project, '.qoder/skills')).sort(), [
    'fix-bug',
    'review-diff',
  ]);
  const next = fs.readFileSync(path.join(project, '.qoder/rules/next-conventions.md'), 'utf8');
  assert.match(next, /src\/app\//);
  assert.doesNotMatch(next, /\{\{/);
});
const posix = { skip: process.platform === 'win32' };
function codingFixture(t: TestContext) {
  const base = fixture(t);
  const { project, bin, home, run } = base;
  const exe = path.join(bin, 'qoder');
  fs.copyFileSync(fileURLToPath(new URL('./fixtures/acp-agent.stub', import.meta.url)), exe);
  fs.chmodSync(exe, 0o755);
  fs.outputJsonSync(path.join(project, 'package.json'), {
    dependencies: { react: '19', antd: '5' },
    packageManager: 'npm@10',
    scripts: { verify: 'node -e "console.log(42)"', lint: 'node -e "process.exit(7)"' },
  });
  fs.outputFileSync(path.join(project, 'src/App.jsx'), 'before');
  fs.outputFileSync(path.join(project, '.env'), 'private-text');
  fs.outputJsonSync(path.join(home, '.fe-kit/providers.json'), { defaultProvider: 'qoder' });
  const invoke = (task: string, flags: string[] = [], ok = true) =>
    JSON.parse(run(['ai', 'run', task, '--yes', '--json', ...flags], ok));
  return { ...base, exe, invoke };
}

test('ai run preflight and dry run never start a provider or check', posix, (t) => {
  const { home, project, invoke, run } = codingFixture(t);
  const result = invoke('修复弹窗重复提交', ['--dry-run', '--verify']);
  assert.equal(result.skill, 'fix-bug');
  assert.equal(result.verification, 'npm run verify');
  assert.match(result.prompt, /src\/App.jsx/);
  assert.doesNotMatch(result.prompt, /private-text/);
  assert.match(JSON.parse(run(['ai', 'run', 'test', '--json'], false)).error, /--yes/);
  assert.match(invoke('test', ['--provider', 'codex'], false).error, /adapter/);
  assert.match(invoke('test', ['--skill', 'missing'], false).error, /Skill/);
  assert.match(invoke('test', ['--verify', 'unknown'], false).error, /existing check/);
  assert.equal(fs.existsSync(path.join(home, 'started')), false);
  assert.equal(fs.existsSync(path.join(project, '.fe-kit')), false);
});

test(
  'ai run sends the previewed context and reports new and previously dirty files',
  posix,
  (t) => {
    const { home, project, invoke } = codingFixture(t);
    execFileSync('git', ['init', '-q'], { cwd: project });
    const task = '新增一个按钮 EDIT';
    const plan = invoke(task, ['--dry-run', '--verify']);
    const result = invoke(task, ['--verify']);
    assert.equal(result.output, 'hello world');
    assert.equal(result.provider, 'qoder');
    assert.equal(result.skill, 'implement-feature');
    assert.equal(result.stopReason, 'end_turn');
    assert.equal(result.check.exitCode, 0);
    assert.match(result.check.tail, /42/);
    assert.equal(fs.readFileSync(path.join(home, 'prompt'), 'utf8'), plan.prompt);
    assert.deepEqual(result.changes, [
      { file: 'new name.js', before: null, after: '??' },
      { file: 'src/App.jsx', before: '??', after: '??' },
    ]);
    assert.equal(fs.readFileSync(path.join(project, 'src/App.jsx'), 'utf8'), 'changed');
  },
);

test('noninteractive tools cannot inherit approval from --yes', posix, (t) => {
  const { home, invoke } = codingFixture(t);
  const result = invoke('PERMISSION', ['--verify'], false);
  assert.equal(result.denied, 1);
  assert.equal(result.check, null);
  assert.deepEqual(fs.readJsonSync(path.join(home, 'decision')), {
    outcome: 'selected',
    optionId: 'reject_once-id',
  });
});

test(
  'timeout cancels the active session, auth and partial turns fail without verification',
  posix,
  (t) => {
    const { project, home, invoke } = codingFixture(t);
    assert.match(invoke('STALL', ['--timeout', '2'], false).error, /timed out/);
    assert.equal(fs.readFileSync(path.join(home, 'cancel'), 'utf8'), 'test-session');
    assert.equal(invoke('LIMIT', ['--verify'], false).stopReason, 'max_tokens');
    assert.match(invoke('EXIT', [], false).error, /session\/prompt/);
    fs.ensureFileSync(path.join(project, 'auth'));
    assert.match(invoke('test', [], false).error, /Authentication/);
  },
);

test('verification failures and manifest changes cannot yield a successful run', posix, (t) => {
  const { invoke } = codingFixture(t);
  const result = invoke('test', ['--verify', 'lint', '--skill', 'none'], false);
  assert.equal(result.check.exitCode, 7);
  assert.equal(result.skill, null);
  assert.equal(result.changes, null);
  assert.match(invoke('MANIFEST', ['--verify'], false).error, /package.json changed/);
});
test(
  'an approved permission is granted once even when persistent access is offered first',
  posix,
  async (t) => {
    const { exe, project, home } = codingFixture(t);
    let confirmed = false;
    const result = await runSession({
      file: exe,
      args: ['--acp'],
      root: project,
      prompt: 'PERMISSION',
      signal: AbortSignal.timeout(5000),
      update: () => {},
      approve: async (request) => {
        confirmed = request.toolCall.title === 'edit';
        return confirmed;
      },
    });
    assert.equal(confirmed, true);
    assert.equal(result.denied, 0);
    assert.deepEqual(fs.readJsonSync(path.join(home, 'decision')), {
      outcome: 'selected',
      optionId: 'allow_once-id',
    });
  },
);

test('a one-off provider override leaves the device default intact', posix, (t) => {
  const { home, invoke } = codingFixture(t);
  const prefs = path.join(home, '.fe-kit/providers.json');
  fs.writeJsonSync(prefs, { defaultProvider: 'codex' });
  const result = invoke('新增页面', ['--provider', 'qoder', '--skill', 'review-diff']);
  assert.equal(result.skill, 'review-diff');
  assert.equal(result.provider, 'qoder');
  assert.equal(result.check, null);
  assert.deepEqual(fs.readJsonSync(prefs), { defaultProvider: 'codex' });
});
test(
  'auto checks prefer aggregate scripts, repair once with filtered diagnostics and recheck from the start',
  posix,
  (t) => {
    const { home, project, invoke } = codingFixture(t);
    assert.equal(invoke('test', ['--verify', 'auto', '--dry-run']).verification, 'npm run verify');
    const file = path.join(project, 'package.json');
    fs.writeJsonSync(file, {
      ...fs.readJsonSync(file),
      scripts: {
        lint: 'node -e "console.log(1)"',
        'type-check': 'node check.cjs',
        'test:unit': 'node -e "console.log(2)"',
        test: 'node never.cjs',
        'test:e2e': 'node never.cjs',
      },
    });
    fs.writeFileSync(
      path.join(project, 'check.cjs'),
      [
        "if (require('fs').readFileSync('src/App.jsx','utf8') !== 'fixed') {",
        "console.error('src/App.jsx:7 error TS2345');",
        "console.error('ERROR API_KEY=do-not-forward'); process.exit(2);}",
      ].join('\n'),
    );
    const result = invoke('修复提交 EDIT', ['--verify', 'auto', '--repair']);
    assert.equal(result.ok, true);
    assert.deepEqual(
      result.attempts.map((a: { checks: { exitCode: number }[] }) =>
        a.checks.map((c) => c.exitCode),
      ),
      [
        [0, 2],
        [0, 0, 0],
      ],
    );
    assert.equal(result.check.exitCode, 0);
    const prompt = fs.readFileSync(path.join(home, 'prompt'), 'utf8');
    assert.match(prompt, /修复提交 EDIT/);
    assert.match(prompt, /fix-bug/);
    assert.match(prompt, /TS2345/);
    assert.doesNotMatch(prompt, /do-not-forward/);
  },
);

test('repair is opt-in, bounded and only triggered by a failed check', posix, (t) => {
  const { home, invoke } = codingFixture(t);
  for (const flags of [
    ['--repair'],
    ['--verify', '--repair', '4'],
    ['--skill', 'review-diff', '--verify', '--repair'],
  ])
    assert.match(invoke('test', flags, false).error, /--repair/);
  assert.match(invoke('test', ['--review'], false).error, /Git/);
  assert.equal(fs.existsSync(path.join(home, 'started')), false);
  const flags = ['--verify', 'lint', '--repair', '2'];
  const exhausted = invoke('fix', flags, false);
  assert.equal(exhausted.attempts.length, 3);
  assert.equal(exhausted.check.exitCode, 7);
  assert.equal(invoke('PERMISSION', flags, false).attempts.length, 1);
  assert.equal(invoke('MANIFEST', flags, false).attempts.length, 1);
});

function reviewFixture(t: TestContext) {
  const base = codingFixture(t);
  const { project, run } = base;
  const git = (...args: string[]) => execFileSync('git', args, { cwd: project, encoding: 'utf8' });
  git('init', '-q');
  fs.writeFileSync(path.join(project, '.gitignore'), 'ignored.js\n');
  fs.outputFileSync(path.join(project, 'src/removed.ts'), 'keep this\n', { mode: 0o755 });
  git('add', 'src/App.jsx', 'src/removed.ts', 'package.json');
  fs.writeFileSync(path.join(project, 'src/App.jsx'), 'user edits');
  fs.writeFileSync(path.join(project, 'src/draft.ts'), 'untracked draft');
  const rollback = (id: string, flags: string[], ok = true) =>
    JSON.parse(run(['ai', 'rollback', id, '--json', ...flags], ok));
  return { ...base, git, rollback };
}

test(
  'review and rollback of failed runs preserve the index, dirty and untracked work',
  posix,
  (t) => {
    const { home, project, invoke, git, rollback } = reviewFixture(t);
    const app = path.join(project, 'src/App.jsx');
    const index = git('ls-files', '--stage');
    const plan = invoke('REVIEW', ['--review', '--dry-run']);
    assert.equal(plan.reviewRequested, true);
    assert.equal(fs.existsSync(path.join(home, '.fe-kit/runs')), false);
    const { review } = invoke('REVIEW', ['--review', '--verify', 'lint'], false);
    assert.match(review.diff, /-user edits/);
    assert.match(review.diff, /\+changed/);
    assert.deepEqual(review.skipped, ['.env']);
    assert.doesNotMatch(review.diff, /private-text|ignored.js/);
    const id = review.rollbackId;
    const backup = path.join(home, '.fe-kit/runs', id + '.json');
    assert.equal(fs.statSync(backup).mode & 0o777, 0o600);
    assert.doesNotMatch(fs.readFileSync(backup, 'utf8'), /private-text/);
    assert.match(rollback(id, [], false).error, /--yes/);
    const preview = rollback(id, ['--dry-run']);
    assert.equal(preview.restored, false);
    assert.match(preview.diff, /\+user edits/);
    assert.equal(fs.readFileSync(app, 'utf8'), 'changed');
    assert.equal(rollback(id, ['--yes']).restored, true);
    assert.equal(fs.readFileSync(app, 'utf8'), 'user edits');
    assert.equal(fs.readFileSync(path.join(project, 'src/draft.ts'), 'utf8'), 'untracked draft');
    assert.equal(fs.readFileSync(path.join(project, 'src/removed.ts'), 'utf8'), 'keep this\n');
    assert.equal(fs.statSync(path.join(project, 'src/removed.ts')).mode & 0o777, 0o755);
    assert.equal(fs.existsSync(path.join(project, 'new name.js')), false);
    assert.equal(fs.readFileSync(path.join(project, '.env'), 'utf8'), 'new-private-text');
    assert.equal(git('ls-files', '--stage'), index);
  },
);

test('rollback checks all paths and the index before touching any file', posix, (t) => {
  const { project, home, invoke, git, rollback } = reviewFixture(t);
  const {
    review: { rollbackId: id },
  } = invoke('EDIT', ['--review']);
  const app = path.join(project, 'src/App.jsx');
  const newFile = path.join(project, 'new name.js');
  fs.writeFileSync(app, 'later work');
  assert.match(rollback(id, ['--yes'], false).error, /changed/);
  assert.equal(fs.readFileSync(newFile, 'utf8'), 'new');
  fs.writeFileSync(app, 'changed');
  const src = path.join(project, 'src');
  const moved = path.join(home, 'moved');
  fs.renameSync(src, moved);
  fs.symlinkSync(moved, src);
  assert.match(rollback(id, ['--yes'], false).error, /unsafe/);
  assert.equal(fs.readFileSync(app, 'utf8'), 'changed');
  fs.unlinkSync(src);
  fs.renameSync(moved, src);
  git('add', 'src/App.jsx');
  assert.match(rollback(id, ['--yes'], false).error, /index/);
  assert.equal(fs.readFileSync(newFile, 'utf8'), 'new');
  fs.appendFileSync(path.join(home, '.fe-kit/runs', id + '.json'), ' ');
  assert.match(rollback(id, ['--yes'], false).error, /record changed/);
  assert.match(rollback('../test', ['--yes'], false).error, /Invalid/);
});
test(
  'review is scoped to the current package, skips previously ignored files, and disables rollback on staging',
  posix,
  (t) => {
    const { home, project, invoke } = codingFixture(t);
    const root = path.dirname(project);
    execFileSync('git', ['init', '-q'], { cwd: root });
    fs.writeFileSync(path.join(project, '.gitignore'), 'local.js\n');
    fs.writeFileSync(path.join(project, 'local.js'), 'previously ignored');
    const file = path.join(project, 'package.json');
    fs.writeJsonSync(file, {
      ...fs.readJsonSync(file),
      scripts: {
        verify: "node -e \"require('fs').writeFileSync('.gitignore','')\"",
        lint: 'git add src/App.jsx',
      },
    });
    const result = invoke('EDIT', ['--review', '--verify']);
    assert.deepEqual(result.review.files.sort(), ['new name.js', 'src/App.jsx']);
    assert.deepEqual(result.review.skipped.sort(), ['.gitignore', 'local.js']);
    assert.doesNotMatch(result.review.diff, /previously ignored/);
    assert.ok(result.review.rollbackId);
    fs.writeFileSync(path.join(project, 'src/App.jsx'), 'another edit');
    const staged = invoke('EDIT', ['--review', '--verify', 'lint']);
    assert.equal(staged.review.indexChanged, true);
    assert.equal(staged.review.rollbackId, null);
    assert.equal(fs.readdirSync(path.join(home, '.fe-kit/runs')).length, 1);
  },
);

test('manifest changes by a check prevent further scripts and repair attempts', posix, (t) => {
  const { project, invoke } = codingFixture(t);
  const file = path.join(project, 'package.json');
  fs.writeJsonSync(file, {
    ...fs.readJsonSync(file),
    scripts: {
      lint: "node -e \"require('fs').writeFileSync('package.json','{}')\"",
      test: 'node never.cjs',
    },
  });
  const result = invoke('test', ['--verify', 'auto', '--repair'], false);
  assert.match(result.error, /package.json changed/);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0].checks.length, 1);
});

test(
  'local acceptance, baseline, repair and repeat verification separate build from behavior',
  posix,
  (t) => {
    const { project, bin, run, invoke, home } = codingFixture(t);
    const component = 'tests/orders.test.ts',
      browser = 'e2e/orders.spec.ts';
    const flags = ['--component', component, '--browser', browser, '--scenario', 'pagination'];
    const pkg = path.join(project, 'package.json');
    fs.writeJsonSync(pkg, {
      packageManager: 'npm@10',
      dependencies: { react: '19' },
      scripts: {
        build: 'node -e "console.log(42)"',
        test: 'vitest run',
        'test:e2e': 'playwright test',
      },
    });
    for (const file of [component, browser]) fs.outputFileSync(path.join(project, file), 'fixture');
    for (const name of ['vitest', 'playwright']) {
      const program = path.join(bin, name);
      fs.copyFileSync(
        fileURLToPath(new URL('./fixtures/acceptance-runner.stub', import.meta.url)),
        program,
      );
      fs.chmodSync(program, 0o755);
    }
    const local = ['ai', 'accept', ...flags, '--json'];
    assert.match(run(local, false), /--yes/);
    assert.equal(JSON.parse(run([...local, '--dry-run'])).acceptance.rounds.length, 0);
    const failed = JSON.parse(run([...local, '--yes'], false));
    assert.equal(failed.acceptance.status, 'failed');
    assert.equal(failed.acceptance.rounds[0].results.length, 2);
    assert.ok(!fs.existsSync(path.join(home, 'started')));
    const result = invoke('修复分页 EDIT', [...flags, '--verify', 'build', '--repair', '1']);
    assert.equal(result.attempts[0].checks[0].exitCode, 0);
    assert.equal(result.attempts[0].checks[1].exitCode, 1);
    assert.equal(result.acceptance.status, 'passed');
    assert.equal(result.acceptance.regression, 'failed-to-passed');
    assert.deepEqual(
      result.acceptance.rounds.map((r: { status: string }) => r.status),
      ['failed', 'failed', 'passed'],
    );
    assert.doesNotMatch(
      JSON.stringify(result) + fs.readFileSync(path.join(home, 'prompt'), 'utf8'),
      /private-assertion-text|private-console-output|secret.png/,
    );
    const again = invoke('检查分页', flags);
    assert.equal(again.acceptance.regression, 'already-passing');
  },
);

test('missing tests provide a pending manual checklist and do not start ACP', posix, (t) => {
  const { home, run, invoke } = codingFixture(t);
  const options = ['--scenario', 'double-submit', '--browser', 'e2e/missing.spec.ts'];
  const manual = JSON.parse(run(['ai', 'accept', ...options, '--json'], false));
  assert.equal(manual.acceptance.status, 'pending');
  assert.match(manual.acceptance.manual.join(' '), /回车/);
  assert.match(invoke('fix', options, false).error, /pending/);
  assert.ok(!fs.existsSync(path.join(home, 'started')));
  for (const file of [
    '../../outside.test.js',
    '--option.test.ts',
    'src/.env.test.ts',
    'src/answer.js',
  ])
    assert.match(
      run(['ai', 'accept', '--component', file, '--dry-run', '--json'], false),
      /package-relative/,
    );
});
