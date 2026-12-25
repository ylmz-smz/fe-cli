import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { z } from 'zod';

export type Layer = 'component' | 'browser';
export type Outcome = 'passed' | 'failed' | 'pending';
export interface Evidence {
  layer: Layer;
  file: string;
  status: Outcome;
  reason?: string;
  cases: { name: string; status: Outcome }[];
}

const vitest = z.object({
  success: z.boolean(),
  testResults: z.array(
    z.object({
      name: z.string(),
      assertionResults: z.array(z.object({ fullName: z.string(), status: z.string() })),
    }),
  ),
});

const suite = z.object({
  title: z.string(),
  specs: z.array(
    z.object({
      title: z.string(),
      file: z.string(),
      tests: z.array(
        z.object({
          projectName: z.string(),
          expectedStatus: z.string(),
          status: z.string(),
          results: z.array(
            z.object({
              status: z.string(),
              error: z.object({ message: z.string().optional() }).optional(),
            }),
          ),
        }),
      ),
    }),
  ),
  get suites(): z.ZodOptional<z.ZodArray<typeof suite>> {
    return z.array(suite).optional();
  },
});
const playwright = z.object({
  config: z.object({ rootDir: z.string() }),
  errors: z.array(z.unknown()),
  suites: z.array(suite),
});

const clean = (text: string) =>
  stripVTControlCharacters(text)
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .trim();

// Only case identities and outcomes leave the reporter. Never forward raw errors or attachments.
export function readEvidence(
  root: string,
  layer: Layer,
  file: string,
  scenario: string | undefined,
  data: unknown,
  exitCode: number | null,
): Evidence {
  const cases: Evidence['cases'] = [];
  const target = path.resolve(root, file);
  const matches = (name: string) => !scenario || name.split(/\s+/).includes('@' + scenario);
  const pending = (reason: string): Evidence => ({ layer, file, cases, status: 'pending', reason });
  let complete = true;
  let missingBrowser = false;
  if (layer === 'component') {
    const report = vitest.safeParse(data);
    if (!report.success) return pending('Missing or invalid Vitest JSON report');
    complete = report.data.success;
    for (const suite of report.data.testResults) {
      if (path.resolve(root, suite.name) !== target) continue;
      for (const test of suite.assertionResults) {
        if (!matches(test.fullName)) continue;
        cases.push({
          name: clean(test.fullName),
          status:
            test.status === 'passed' ? 'passed' : test.status === 'failed' ? 'failed' : 'pending',
        });
      }
    }
  } else {
    const report = playwright.safeParse(data);
    if (!report.success) return pending('Missing or invalid Playwright JSON report');
    complete = !report.data.errors.length;
    const dir = path.resolve(root, report.data.config.rootDir);
    function visit(group: z.infer<typeof suite>, parents: string[]) {
      const titles = [...parents, group.title];
      for (const spec of group.specs) {
        if (path.resolve(dir, spec.file) !== target) continue;
        const title = [...titles, spec.title].join(' ');
        if (!matches(title)) continue;
        for (const test of spec.tests) {
          const result = test.results.at(-1);
          let status: Outcome = 'pending';
          const unavailable =
            /browserType\.launch|executable doesn't exist|playwright install|cannot find module/i.test(
              result?.error?.message ?? '',
            );
          if (unavailable) missingBrowser = true;
          if (!unavailable && test.expectedStatus === 'passed') {
            if (
              test.status === 'expected' &&
              test.results.length === 1 &&
              result?.status === 'passed'
            )
              status = 'passed';
            if (
              test.status === 'unexpected' &&
              ['failed', 'timedOut'].includes(result?.status ?? '')
            )
              status = 'failed';
          }
          cases.push({ name: clean(test.projectName + ' ' + title), status });
        }
      }
      for (const child of group.suites ?? []) visit(child, titles);
    }
    for (const group of report.data.suites) visit(group, []);
  }
  if (!cases.length) return pending('No matching cases executed');
  if (exitCode === null) return pending('Runner interrupted');
  if (cases.some((c) => c.status === 'failed')) return { layer, file, cases, status: 'failed' };
  if (missingBrowser)
    return pending(
      'Browser failed to launch. Check the Playwright browser installation and project configuration.',
    );
  if (!complete || exitCode !== 0 || cases.some((c) => c.status !== 'passed'))
    return pending('Skipped, flaky, missing environment or incomplete run');
  return { layer, file, cases, status: 'passed' };
}

export function outcome(results: Evidence[]): Outcome {
  if (results.some((r) => r.status === 'failed')) return 'failed';
  return results.length && results.every((r) => r.status === 'passed') ? 'passed' : 'pending';
}

export function formatEvidence(rows: Evidence[]) {
  return rows
    .map(
      (r) =>
        r.layer +
        ' ' +
        r.file +
        ' — ' +
        r.status +
        (r.reason ? ' (' + r.reason + ')' : '') +
        r.cases.map((c) => '\n  ' + c.status + ' ' + c.name).join(''),
    )
    .join('\n');
}
