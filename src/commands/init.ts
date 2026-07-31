import { runInitPrompts } from '../prompts/init-prompts.js';
import { generateProject } from '../generators/project-generator.js';
import { generateBootstrapArtifacts } from '../generators/bootstrap-generator.js';
import { generateLintConfigs } from '../generators/lint-generator.js';
import { writeFeKitMeta } from '../generators/fe-kit-meta-generator.js';
import { generateReadme } from '../generators/readme-generator.js';
import { applyAdapters } from '../core/apply-adapters.js';
import { normalizeInitCommandOptions } from '../core/cli-options.js';
import type { InitCommandOptions } from '../core/cli-options.js';
import { runPostInitTasks } from '../core/post-init.js';
import { logger } from '../utils/index.js';
import { DEV_TOOL_LABELS } from '../constants/tools.js';
import {
  createProjectProfile,
  projectProfileToInitAnswers,
} from '../core/project-profile.js';

export async function initializeProject(answers: Awaited<ReturnType<typeof runInitPrompts>> extends infer T ? Exclude<T, null> : never): Promise<void> {
  const profile = createProjectProfile(answers);
  const generatorAnswers = projectProfileToInitAnswers(profile, answers.projectPath);

  logger.section('Generate project');
  await generateProject(generatorAnswers);
  await generateBootstrapArtifacts(generatorAnswers);
  await generateLintConfigs(generatorAnswers);
  await generateReadme(generatorAnswers);

  logger.section('Configure editors');
  await applyAdapters(answers.projectPath, generatorAnswers);
  await writeFeKitMeta(answers.projectPath, profile);
}

export async function initCommand(options: InitCommandOptions = {}): Promise<void> {
  logger.section('fe-kit init');

  const normalized = normalizeInitCommandOptions(options);
  const answers = await runInitPrompts(normalized);
  if (!answers) return;
  if (normalized.dryRun) return;

  await initializeProject(answers);
  await runPostInitTasks(answers.projectPath, {
    install: answers.install,
    packageManager: answers.packageManager,
    gitInit: answers.gitInit,
    gitCommit: answers.gitCommit,
    gitMessage: answers.gitMessage,
  });

  const packageManager = answers.packageManager ?? 'pnpm';
  const installCommand = `${packageManager} install`;
  const devCommand = packageManager === 'npm' ? 'npm run dev' : `${packageManager} dev`;
  const nextSteps: Array<readonly [string, string]> = answers.install === false
    ? [
        ['Install', `cd ${JSON.stringify(answers.projectPath)} && ${installCommand}`],
        ['Start', devCommand],
      ]
    : [['Next', `cd ${JSON.stringify(answers.projectPath)} && ${devCommand}`]];

  logger.summary('Project ready', [
    ['Path', answers.projectPath],
    ['Stack', `${answers.framework} + ${answers.bundler}`],
    ['Editors', answers.devTools.map((tool) => DEV_TOOL_LABELS[tool]).join(', ')],
    ['Assets', `${answers.skills.length} skills, ${answers.mcpServers.length} MCP servers`],
    ...nextSteps,
  ]);
}
