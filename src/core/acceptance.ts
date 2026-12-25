import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Analysis } from './analyze-project.js';
import { guardManifest, runScript, type CheckResult, type planCheck } from './run-report.js';
import { readVersion } from './run-review.js';
import {
  readEvidence,
  formatEvidence,
  outcome,
  type Layer,
  type Evidence,
  type Outcome,
} from './acceptance-report.js';

export interface AcceptanceOptions {
  component?: string;
  browser?: string;
  scenario?: string;
}

const scenarios = {
  pagination: [
    '进入有多页数据的列表并切到第 3 页，确认页码和请求参数。',
    '切换筛选条件，确认请求第 1 页、列表刷新且旧请求不会覆盖结果。',
    '清空筛选，确认恢复默认参数和第 1 页。',
  ],
  'double-submit': [
    '使用测试数据延迟响应，连续点击两次并尝试回车提交。',
    '确认处理中只发出一次写请求，页面显示等待状态。',
    '模拟失败后重试，确认恢复可操作状态且只新增一次请求。',
  ],
};

interface Round {
  phase: 'before' | 'after' | 'current';
  status: Outcome;
  results: Evidence[];
}

function target(root: string, layer: Layer, file: string, project: Analysis) {
  if (
    !/^[\p{L}\p{N}_][\p{L}\p{N}_./-]*\.(test|spec)\.[cm]?[jt]sx?$/u.test(file) ||
    file.split('/').some((part) => !part || part.startsWith('.') || part === 'node_modules')
  )
    throw new Error('Use a package-relative .test or .spec path without options or wildcards.');
  const source = readVersion(root, file);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const scripts =
    layer === 'component' ? ['test:component', 'test:unit', 'test'] : ['test:e2e', 'e2e'];
  const runner = layer === 'component' ? 'vitest run' : 'playwright test';
  const script = scripts.find(
    (name) => project.checks.includes(name) && pkg.scripts?.[name]?.trim() === runner,
  );
  const reason = !source
    ? 'Test file missing or unsafe'
    : !project.packageManager
      ? 'Unknown package manager'
      : !script
        ? 'Requires an existing ' + runner + ' script'
        : undefined;
  const command = reason ? undefined : project.packageManager + ' run ' + script + ' ' + file;
  return { layer, file, script, source, reason, command };
}

export function planAcceptance(root: string, project: Analysis, options: AcceptanceOptions) {
  const { component, browser, scenario } = options;
  if (component === undefined && browser === undefined && scenario === undefined) return;
  if (scenario !== undefined && scenario !== 'pagination' && scenario !== 'double-submit')
    throw new Error('Choose --scenario pagination or double-submit.');
  const manual = scenario
    ? scenarios[scenario]
    : ['复现原问题，核对操作前后的页面状态、请求次数和结果，并复测失败恢复。'];
  const assertManifest = guardManifest(root);
  const configFiles = ['vitest', 'playwright', 'vite'].flatMap((name) =>
    ['ts', 'mts', 'cts', 'js', 'cjs', 'mjs'].map((ext) => name + '.config.' + ext),
  );
  const configs = configFiles.map((file) => ({ file, version: readVersion(root, file) }));
  function configsUnchanged() {
    return configs.every(({ file, version }) => {
      const current = readVersion(root, file);
      return (
        version !== undefined &&
        current !== undefined &&
        current?.text === version?.text &&
        current?.mode === version?.mode
      );
    });
  }
  const targets = [
    ...(component === undefined ? [] : [target(root, 'component', component, project)]),
    ...(browser === undefined ? [] : [target(root, 'browser', browser, project)]),
  ];
  const rounds: Round[] = [];
  const report = {
    scenario: scenario ?? null,
    manual,
    targets: targets.map(({ layer, file, command, reason }) => ({ layer, file, command, reason })),
    rounds,
    get status(): Outcome {
      const last = rounds.at(-1);
      return !last || last.phase === 'before' ? 'pending' : last.status;
    },
    get regression() {
      if (rounds[0]?.phase !== 'before' || this.status === 'pending') return 'unconfirmed';
      if (this.status === 'failed')
        return rounds[0].status === 'passed' ? 'regressed' : 'still-failing';
      return rounds[0].status === 'failed' ? 'failed-to-passed' : 'already-passing';
    },
  };
  const command =
    (targets.map((t) => t.command ?? t.layer + ' unavailable').join(' + ') ||
      'manual review required') + (scenario ? ' (@' + scenario + ')' : '');
  const unchanged = (t: (typeof targets)[number]) => {
    const latest = readVersion(root, t.file);
    return latest && latest.text === t.source?.text && latest.mode === t.source.mode;
  };

  async function run(phase: Round['phase'], signal: AbortSignal, log: (line: string) => void) {
    const round: Round = { phase, results: [], status: 'pending' };
    rounds.push(round);
    for (const t of targets) {
      signal.throwIfAborted();
      assertManifest();
      const { file, layer, script } = t;
      const pending = (reason: string): Evidence => ({
        layer,
        file,
        status: 'pending',
        reason,
        cases: [],
      });
      if (!configsUnchanged()) {
        round.results.push(pending('Test configuration changed or unsafe'));
        continue;
      }
      if (t.reason || !script || !project.packageManager || !unchanged(t)) {
        round.results.push(pending(t.reason ?? 'Test file changed'));
        continue;
      }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-kit-accept-'));
      const output = path.join(dir, 'report.json');
      try {
        const pattern = layer === 'browser' ? file.replaceAll('.', '[.]') + '$' : file;
        const args = [pattern, '--reporter=json'];
        const env: NodeJS.ProcessEnv = { ...process.env, CI: 'true' };
        if (layer === 'component') {
          args.push('--outputFile=' + output);
        } else {
          env.PLAYWRIGHT_JSON_OUTPUT_FILE = output;
          args.push(
            '--retries=0',
            '--update-snapshots=none',
            '--output=' + path.join(dir, 'results'),
          );
        }
        if (scenario) args.push(layer === 'component' ? '-t' : '--grep', '@' + scenario);
        log(phase + ' · ' + t.command);
        let row: Evidence;
        try {
          const { exitCode } = await runScript(
            root,
            project.packageManager,
            script,
            signal,
            args,
            env,
          );
          const stat = fs.lstatSync(output);
          if (!stat.isFile() || stat.nlink !== 1 || stat.size > 4 * 1024 * 1024)
            throw new Error('Unsafe report');
          row = readEvidence(
            fs.realpathSync(root),
            layer,
            file,
            scenario,
            JSON.parse(fs.readFileSync(output, 'utf8')),
            exitCode,
          );
        } catch {
          signal.throwIfAborted();
          row = pending('Runner unavailable or missing valid report (4 MiB limit)');
        }
        assertManifest();
        const original = rounds[0].results.find((r) => r.layer === layer);
        const names = (r: Evidence) => JSON.stringify(r.cases.map((c) => c.name).sort());
        if (original && row.cases.length && names(original) !== names(row))
          row = pending('Test case identities changed');
        round.results.push(row);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
    const sameConfig = configsUnchanged();
    for (const [index, t] of targets.entries()) {
      if (!sameConfig || (t.source && !unchanged(t)))
        round.results[index] = {
          layer: t.layer,
          file: t.file,
          status: 'pending',
          reason: sameConfig ? 'Test file changed' : 'Test configuration changed or unsafe',
          cases: [],
        };
    }
    round.status = outcome(round.results);
    log(phase + ' — ' + round.status + '\n' + formatEvidence(round.results));
    if (round.status !== 'passed') log(manual.join('\n'));
    return round;
  }
  return { command, report, run, assertManifest };
}

export type Acceptance = NonNullable<ReturnType<typeof planAcceptance>>;
export function withAcceptance(
  check: ReturnType<typeof planCheck>,
  acceptance?: Acceptance,
): ReturnType<typeof planCheck> {
  if (!acceptance) return check;
  return {
    command: [check?.command, acceptance.command].filter(Boolean).join(' && '),
    assertManifest: acceptance.assertManifest,
    async run(signal: AbortSignal, results: CheckResult[], log: (line: string) => void) {
      await check?.run(signal, results, log);
      if (results.length && results.at(-1)?.exitCode !== 0) {
        acceptance.report.rounds.push({ phase: 'after', status: 'pending', results: [] });
        log('Acceptance pending — earlier verification failed.');
        return;
      }
      const round = await acceptance.run('after', signal, log);
      // Only a fixed outcome is eligible for repair. Never send a test report to the gateway.
      results.push({
        command: 'frontend acceptance',
        exitCode: round.status === 'passed' ? 0 : round.status === 'failed' ? 1 : null,
        tail: round.results.map((r) => r.layer + ' ' + r.status).join('\n'),
      });
    },
  };
}

export async function baseline(
  acceptance: Acceptance,
  signal: AbortSignal,
  log: (line: string) => void,
) {
  const round = await acceptance.run('before', signal, log);
  if (
    !round.results.length ||
    round.results.some((r) => r.status === 'pending' || r.cases.some((c) => c.status === 'pending'))
  )
    throw new Error('Acceptance pending. Resolve unavailable or skipped tests before coding.');
}
