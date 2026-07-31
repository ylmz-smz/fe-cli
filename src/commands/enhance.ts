import path from 'node:path';
import fs from 'fs-extra';
import { detectProject } from '../core/detect-project.js';
import type { ProjectDetection } from '../core/detect-project.js';
import { detectStack, summarizeStack } from '../core/detect-stack.js';
import type { StackDetection } from '../core/detect-stack.js';
import { runEnhancePrompts } from '../prompts/enhance-prompts.js';
import { resolveEnhanceDefaults } from '../core/resolve-enhance-defaults.js';
import { normalizeEnhanceCommandOptions } from '../core/cli-options.js';
import type { EnhanceCommandOptions } from '../core/cli-options.js';
import { updateFeKitMeta } from '../generators/fe-kit-meta-generator.js';
import { generateQualityTooling } from '../generators/quality-generator.js';
import { applyAdapters } from '../core/apply-adapters.js';
import { logger } from '../utils/index.js';
import { DEV_TOOL_LABELS } from '../constants/tools.js';
import type { Router, StateManagement } from '../types/project-profile.js';

export async function enhanceCommand(options: EnhanceCommandOptions = {}): Promise<void> {
  logger.section('fe-kit enhance');
  logger.step('Analyzing current project...');

  const projectRoot = process.cwd();

  const classicDetection = await detectProject(projectRoot);
  const stack: StackDetection | null = classicDetection
    ? await toStackDetection(projectRoot, classicDetection)
    : await detectStack(projectRoot);

  if (!stack) {
    logger.error(
      'Could not detect a project in the current directory. ' +
      'Make sure package.json exists.',
    );
    process.exitCode = 1;
    return;
  }

  logger.info(`Detected: ${summarizeStack(stack)}`);

  const normalized = normalizeEnhanceCommandOptions(options);
  const defaults = await resolveEnhanceDefaults(projectRoot);
  const answers = await runEnhancePrompts(stack, defaults, normalized);
  if (!answers) return;

  if (answers.qualityTools.length > 0) {
    logger.section('Configure engineering');
    await generateQualityTooling(projectRoot, stack, answers.qualityTools);
  }

  logger.section('Configure editors');
  await applyAdapters(projectRoot, {
    framework: stack.framework,
    router: stack.router as Router | undefined,
    stateManagement: stack.stateManagement as StateManagement | undefined,
    ...answers,
  });
  await updateFeKitMeta(projectRoot, classicDetection ?? stack, answers);

  logger.summary('Project enhanced', [
    ['Path', projectRoot],
    ['Stack', summarizeStack(stack)],
    ['Editors', answers.devTools.map((tool) => DEV_TOOL_LABELS[tool]).join(', ')],
    ['Quality', answers.qualityTools.join(', ') || 'No changes'],
    ['Assets', `${answers.skills.length} skills, ${answers.mcpServers.length} MCP servers`],
  ]);
}

async function toStackDetection(
  root: string,
  d: ProjectDetection,
): Promise<StackDetection> {
  return {
    name: d.name,
    projectKind: 'frontend',
    framework: d.framework,
    bundler: d.bundler,
    router: d.router,
    stateManagement: d.stateManagement,
    hasTypeScript: d.hasTypeScript,
    hasGit: await fs.pathExists(path.join(root, '.git')),
  };
}
