import path from 'node:path';
import fs from 'fs-extra';
import type { InitAnswers } from '../types/selections.js';
import { readBootstrapConventionAsset } from '../core/bootstrap-assets.js';
import { logger } from '../utils/logger.js';

export function normalizeFeatureDomains(input: string | string[] | undefined): string[] {
  const values = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];

  return [...new Set(values
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, ''))
    .filter(Boolean))];
}

function frameworkLabel(framework: InitAnswers['framework']): string {
  if (framework === 'next') return 'Next.js';
  return framework === 'react' ? 'React' : 'Vue 3';
}

function runCommand(answers: InitAnswers, script: string): string {
  return `${answers.packageManager ?? 'pnpm'} run ${script}`;
}

function bootstrapDirs(answers: InitAnswers): string[] {
  const { projectPath } = answers;
  const common = [
    path.join(projectPath, 'docs', 'bootstrap'),
    path.join(projectPath, 'docs', 'codebase-map'),
    path.join(projectPath, 'plan'),
    path.join(projectPath, 'tests'),
  ];

  if (answers.framework === 'next') {
    return [
      ...common,
      path.join(projectPath, 'components'),
      path.join(projectPath, 'lib'),
      ...answers.featureDomains.map((domain) =>
        path.join(projectPath, 'app', '(features)', domain),
      ),
    ];
  }

  return [
    ...common,
    path.join(projectPath, 'src', 'features'),
    path.join(projectPath, 'src', 'components'),
    ...(answers.framework === 'vue'
      ? [path.join(projectPath, 'src', 'composables')]
      : []),
    ...(answers.router !== 'none'
      ? [path.join(projectPath, 'src', 'router')]
      : []),
    ...(answers.stateManagement !== 'none'
      ? [path.join(projectPath, 'src', 'stores')]
      : []),
    ...answers.featureDomains.map((domain) =>
      path.join(projectPath, 'src', 'features', domain),
    ),
  ];
}

async function ensureVisibleDirs(dirs: string[]): Promise<void> {
  await Promise.all(dirs.map(async (dir) => {
    await fs.ensureDir(dir);
    await fs.ensureFile(path.join(dir, '.gitkeep'));
  }));
}

function frameworkConventions(answers: InitAnswers): string[] {
  if (answers.framework === 'next') {
    return [
      '- Routes live under the root `app/` directory and use the App Router.',
      '- Prefer Server Components; add `use client` only for browser-only interaction.',
      '- Keep route definitions in the App Router instead of adding a parallel route registry.',
    ];
  }
  if (answers.framework === 'vue') {
    return [
      '- Components use `.vue` single-file components with `<script setup lang="ts">`.',
      '- Reusable reactive logic belongs in `src/composables/`.',
      ...(answers.router === 'vue-router'
        ? ['- Vue Router configuration belongs in `src/router/`.']
        : []),
      ...(answers.stateManagement === 'pinia'
        ? ['- Pinia stores belong in `src/stores/`.']
        : []),
    ];
  }
  return [
    '- Components use `.tsx` function components.',
    '- Reusable stateful behavior belongs in focused `use*` hooks.',
    ...(answers.router === 'react-router'
      ? ['- React Router configuration belongs in `src/router/`.']
      : []),
    ...(answers.stateManagement !== 'none'
      ? ['- Global state belongs in `src/stores/`; keep local UI state local.']
      : []),
  ];
}

function renderAgents(answers: InitAnswers): string {
  const sourceRoot = answers.framework === 'next' ? '`app/`' : '`src/`';
  return [
    '# Project Engineering Contract',
    '',
    '## Stack',
    '',
    `- Runtime: ${frameworkLabel(answers.framework)} + TypeScript`,
    `- Build: ${answers.bundler}`,
    `- Package manager: ${answers.packageManager ?? 'pnpm'}`,
    `- Router: ${answers.router}`,
    `- State management: ${answers.stateManagement}`,
    '',
    '## Boundaries',
    '',
    `- Application code lives in ${sourceRoot}.`,
    '- Consult `.fe-kit/context.md` for detected files and project checks. Verify hints against the source.',
    '- Keep generated metadata under `.fe-kit/`; do not place product code there.',
    '- Keep changes minimal and preserve existing routes, props, APIs, and user workflows.',
    '',
    '## Framework Conventions',
    '',
    ...frameworkConventions(answers),
    '',
    '## Validation',
    '',
    `- Full gate: \`${runCommand(answers, 'verify')}\``,
    `- Formatting: \`${runCommand(answers, 'format:check')}\``,
    `- Lint: \`${runCommand(answers, 'lint')}\``,
    `- Types: \`${runCommand(answers, 'typecheck')}\``,
    `- Tests: \`${runCommand(answers, 'test')}\``,
    `- Build: \`${runCommand(answers, 'build')}\``,
    '',
    'Run the smallest relevant check while editing, then run the full gate before delivery.',
    '',
  ].join('\n');
}

function renderStructure(answers: InitAnswers): string {
  const lines = answers.framework === 'next'
    ? [
        'app/',
        ...(answers.featureDomains.length > 0
          ? answers.featureDomains.map((domain) => `  (features)/${domain}/`)
          : []),
        'components/',
        'lib/',
      ]
    : [
        'src/',
        '  components/',
        ...(answers.framework === 'vue' ? ['  composables/'] : []),
        '  features/',
        ...answers.featureDomains.map((domain) => `    ${domain}/`),
        ...(answers.router !== 'none' ? ['  router/'] : []),
        ...(answers.stateManagement !== 'none' ? ['  stores/'] : []),
      ];

  return [
    '# Project Structure',
    '',
    '```text',
    ...lines,
    'docs/',
    '  bootstrap/',
    '  codebase-map/',
    'plan/',
    'tests/',
    '```',
    '',
  ].join('\n');
}

function renderBootstrapSummary(answers: InitAnswers): string {
  return [
    '# Project Bootstrap',
    '',
    `- Project: ${answers.projectName}`,
    `- Framework: ${frameworkLabel(answers.framework)}`,
    `- Bundler: ${answers.bundler}`,
    `- Router: ${answers.router}`,
    `- State management: ${answers.stateManagement}`,
    `- Unit tests: ${answers.testing?.unit ?? 'none'}`,
    `- E2E tests: ${answers.testing?.e2e ?? 'none'}`,
    `- Validation: \`${runCommand(answers, 'verify')}\``,
    '',
  ].join('\n');
}

function renderChecklist(answers: InitAnswers): string {
  return [
    '# Project Bootstrap Checklist',
    '',
    `- [x] ${frameworkLabel(answers.framework)} + TypeScript selected`,
    `- [x] ${answers.packageManager ?? 'pnpm'} selected`,
    `- [x] Router: ${answers.router}`,
    `- [x] State management: ${answers.stateManagement}`,
    `- [x] Validation command: ${runCommand(answers, 'verify')}`,
    '- [ ] Install dependencies',
    '- [ ] Run the full validation command',
    '',
  ].join('\n');
}

async function writeBootstrapInstructions(
  projectPath: string,
  answers: InitAnswers,
): Promise<void> {
  const template = await readBootstrapConventionAsset(path.join('templates', 'copilot-instructions.template.md'));
  const rendered = template.replaceAll('<app-name>', answers.projectName);
  const instructionsPath = path.join(projectPath, '.github', 'copilot-instructions.md');

  await fs.ensureDir(path.dirname(instructionsPath));
  if (!(await fs.pathExists(instructionsPath))) {
    await fs.writeFile(instructionsPath, rendered.trimEnd() + '\n', { flag: 'wx' });
  }
}

export async function generateBootstrapArtifacts(answers: InitAnswers): Promise<void> {
  const dirs = [
    ...bootstrapDirs(answers),
  ];

  await ensureVisibleDirs(dirs);
  const agentsPath = path.join(answers.projectPath, 'AGENTS.md');

  await Promise.all([
    answers.devTools.length && !(await fs.pathExists(agentsPath)) &&
      fs.writeFile(agentsPath, renderAgents(answers), { flag: 'wx' }),
    fs.writeFile(
      path.join(answers.projectPath, 'docs', 'bootstrap', 'init-checklist.md'),
      renderChecklist(answers),
      'utf-8',
    ),
    answers.devTools.length && fs.writeFile(
      path.join(answers.projectPath, 'docs', 'bootstrap', 'project-bootstrap.prompt.md'),
      renderBootstrapSummary(answers),
      'utf-8',
    ),
    fs.writeFile(
      path.join(answers.projectPath, 'docs', 'bootstrap', 'scaffold-tree.md'),
      renderStructure(answers),
      'utf-8',
    ),
    answers.devTools.length && writeBootstrapInstructions(answers.projectPath, answers),
  ]);

  logger.success('Bootstrap documentation generated');
}
