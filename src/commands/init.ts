import { analyzeProject } from '../core/analyze-project.js';
import { saveContext } from '../core/project-context.js';
import { runInitPrompts } from '../prompts/init-prompts.js';
import { generateProject } from '../generators/project-generator.js';
import { generateBootstrapArtifacts } from '../generators/bootstrap-generator.js';
import { generateLintConfigs } from '../generators/lint-generator.js';
import { writeFeKitMeta } from '../generators/fe-kit-meta-generator.js';
import { generateReadme } from '../generators/readme-generator.js';
import { prepareAdapters } from '../core/apply-adapters.js';
import { planProvider } from './providers.js';
import { saveDefaultProvider } from '../providers/discovery.js';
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

  const apply = generatorAnswers.devTools.length
    ? await prepareAdapters(answers.projectPath, generatorAnswers) : undefined;
  logger.section('Generate project');
  await generateProject(generatorAnswers);
  await generateBootstrapArtifacts(generatorAnswers);
  await generateLintConfigs(generatorAnswers);
  await generateReadme(generatorAnswers);

  if (apply) {
    logger.section('Configure editors');
    await apply();
  }
  await writeFeKitMeta(answers.projectPath, profile);
  if (apply) {
    const state = await saveContext(answers.projectPath, await analyzeProject(answers.projectPath));
    logger.info('Project map .fe-kit/context.md — ' + state);
  }
}

export async function initCommand(options: InitCommandOptions = {}): Promise<void> {
  logger.section('fe-kit init');

  const normalized = normalizeInitCommandOptions(options);
  const answers = await runInitPrompts(normalized);
  if (!answers) return;
  const provider = await planProvider(options, !!answers.devTools.length);
  if (normalized.dryRun || provider === null) return;

  await initializeProject(answers);
  if (provider) await saveDefaultProvider(provider);
  await runPostInitTasks(answers.projectPath, {
    aiEnabled: !!answers.devTools.length,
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
    ['Editors', answers.devTools.map((tool) => DEV_TOOL_LABELS[tool]).join(', ') || 'Disabled'],
    ['Assets', `${answers.skills.length} skills, ${answers.mcpServers.length} MCP servers`],
    ...nextSteps,
  ]);
}
