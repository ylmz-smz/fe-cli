import path from 'node:path';
import fs from 'fs-extra';
import type { InitAnswers } from '../types/selections.js';
import { logger } from '../utils/logger.js';

function runCommand(answers: InitAnswers, script: string): string {
  return `${answers.packageManager ?? 'pnpm'} run ${script}`;
}

function structureBlock(answers: InitAnswers): string {
  if (answers.framework === 'next') {
    return [
      '```text',
      '.',
      '├─ app/                        # App Router routes and layouts',
      '├─ components/                 # Shared components',
      '├─ lib/                        # Shared non-UI utilities',
      '├─ public/                     # Static assets',
      '├─ tests/                      # Unit tests',
      '├─ docs/                       # Project documentation',
      ...(answers.devTools.length ? ['├─ AGENTS.md                   # AI engineering contract'] : []),
      '└─ package.json',
      '```',
    ].join('\n');
  }

  return [
    '```text',
    '.',
    '├─ src/                        # Application source',
    '│  ├─ components/              # Shared components',
    ...(answers.framework === 'vue'
      ? ['│  ├─ composables/              # Reusable reactive logic']
      : []),
    '│  ├─ features/                # Feature-domain code',
    ...(answers.router !== 'none'
      ? ['│  ├─ router/                  # Router configuration']
      : []),
    ...(answers.stateManagement !== 'none'
      ? ['│  └─ stores/                  # Global state']
      : []),
    '├─ public/                     # Static assets',
    '├─ tests/                      # Unit tests',
    '├─ docs/                       # Project documentation',
    ...(answers.devTools.length ? ['├─ AGENTS.md                   # AI engineering contract'] : []),
    '├─ package.json',
    '└─ tsconfig.json',
    '```',
  ].join('\n');
}

export async function generateReadme(answers: InitAnswers): Promise<void> {
  const outPath = path.join(answers.projectPath, 'README.md');
  const pkg = await fs.readJson(path.join(answers.projectPath, 'package.json')) as {
    scripts?: Record<string, string>;
  };
  const commandOrder = [
    'dev',
    'format',
    'format:check',
    'lint',
    'typecheck',
    'test',
    'build',
    'verify',
  ];
  const commands = commandOrder
    .filter((script) => pkg.scripts?.[script])
    .map((script) => `- \`${runCommand(answers, script)}\``);
  const packageManager = answers.packageManager ?? 'pnpm';

  const content = [
    `# ${answers.projectName}`,
    '',
    '由 **fe-kit** 初始化的 TypeScript 前端项目。',
    '',
    '## 环境要求',
    '',
    `- Node.js ${answers.nodeTarget ?? '>=20.19.0'}`,
    `- ${packageManager}`,
    '',
    '## 快速开始',
    '',
    '安装依赖：',
    '',
    '```bash',
    `${packageManager} install`,
    '```',
    '',
    '常用脚本：',
    '',
    ...commands,
    '',
    '## 目录结构',
    '',
    structureBlock(answers),
    '',
    '## 工程约定',
    '',
    ...(answers.devTools.length ? [
      '- 根目录 `AGENTS.md` 是跨 AI 工具共享的工程契约。',
      '- `.github/instructions/` 和编辑器 Rules 只补充文件范围内的框架约定。',
    ] : []),
    '- `docs/bootstrap/` 记录本次初始化的实际项目事实。',
    '',
  ].join('\n');

  await fs.writeFile(outPath, content, 'utf-8');
  logger.success('README.md generated');
}
