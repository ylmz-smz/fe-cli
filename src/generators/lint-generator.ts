import type { QualityTool } from '../constants/lint.js';
import type { InitAnswers } from '../types/selections.js';
import type { StackDetection } from '../core/detect-stack.js';
import { generateQualityTooling } from './quality-generator.js';

export async function generateLintConfigs(answers: InitAnswers): Promise<void> {
  const stack: StackDetection = {
    name: answers.projectName,
    projectKind: 'frontend',
    framework: answers.framework,
    bundler: answers.bundler,
    router: answers.router,
    stateManagement: answers.stateManagement,
    hasTypeScript: true,
    hasGit: false,
  };
  const tools: QualityTool[] = [
    ...answers.lintTools,
    ...(answers.quality?.commitlint ? ['commitlint' as const] : []),
  ];

  await generateQualityTooling(
    answers.projectPath,
    stack,
    tools,
    answers.packageManager ?? 'pnpm',
  );
}
