import path from 'node:path';
import fs from 'fs-extra';
import { analyzeProject, ensureAgents, ruleContext } from '../core/analyze-project.js';
import { contextPath, contextState, renderContext, saveContext } from '../core/project-context.js';
import { summarizeStack } from '../core/detect-stack.js';
import { runEnhancePrompts } from '../prompts/enhance-prompts.js';
import { resolveEnhanceDefaults } from '../core/resolve-enhance-defaults.js';
import { normalizeEnhanceCommandOptions, type EnhanceCommandOptions } from '../core/cli-options.js';
import { updateFeKitMeta } from '../generators/fe-kit-meta-generator.js';
import { generateQualityTooling } from '../generators/quality-generator.js';
import { prepareAdapters } from '../core/apply-adapters.js';
import { logger } from '../utils/index.js';
import { DEV_TOOL_LABELS } from '../constants/tools.js';
import { planProvider } from './providers.js';
import { saveDefaultProvider } from '../providers/discovery.js';

export async function enhanceCommand(options: EnhanceCommandOptions = {}): Promise<void> {
  logger.section(options.aiOnly ? 'fe-kit ai init' : 'fe-kit enhance');
  const root = process.cwd();
  const normalized = normalizeEnhanceCommandOptions(options);
  const stack = await analyzeProject(root);
  logger.info('Detected: ' + summarizeStack(stack));
  const defaults = await resolveEnhanceDefaults(root, options.ai === false);
  const answers = await runEnhancePrompts(stack, defaults, normalized);
  if (!answers) return;
  const enabled = answers.devTools.length > 0;
  const apply = enabled
    ? await prepareAdapters(root, {
        ...ruleContext(stack),
        ...answers,
        aiOnly: options.aiOnly,
      })
    : undefined;
  const agents = (await fs.pathExists(path.join(root, 'AGENTS.md'))) ? 'Preserve' : 'Create';
  const rows: [string, string][] = [
    ['Path', root],
    ['Editors', answers.devTools.map((tool) => DEV_TOOL_LABELS[tool]).join(', ') || 'Disabled'],
    ['Quality', answers.qualityTools.join(', ') || 'No changes'],
    ['Skills selected', answers.skills.join(', ') || 'None'],
    ['MCP', answers.mcpServers.join(', ') || 'None'],
  ];
  if (enabled) {
    rows.push(['AGENTS.md', agents]);
    if (options.dryRun) {
      const state = await contextState(root, renderContext(stack));
      rows.push([
        contextPath,
        state === 'missing' ? 'Create' : state === 'stale' ? 'Refresh' : 'Preserve',
      ]);
    }
  }
  const provider = await planProvider(options, enabled);
  if (options.dryRun) {
    logger.summary('Dry-run plan', rows);
    return;
  }
  if (provider === null) return;
  if (answers.qualityTools.length) {
    logger.section('Configure engineering');
    await generateQualityTooling(root, stack, answers.qualityTools);
  }
  if (apply) {
    logger.section('Configure editors');
    await apply();
    await ensureAgents(root);
    await updateFeKitMeta(root, stack, answers);
    const context = answers.qualityTools.length ? await analyzeProject(root) : stack;
    rows.push([contextPath, await saveContext(root, context)]);
  }
  if (provider) {
    await saveDefaultProvider(provider);
    rows.push(['Device provider default', provider]);
  }
  logger.summary('Project enhanced', rows);
}
