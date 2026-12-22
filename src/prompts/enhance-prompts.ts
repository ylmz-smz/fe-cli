import prompts from 'prompts';
import type { EnhanceAnswers } from '../types/selections.js';
import type { StackDetection } from '../core/detect-stack.js';
import { summarizeStack } from '../core/detect-stack.js';
import type { QualityTool } from '../constants/lint.js';
import {
  DEFAULT_DEV_TOOL,
  DEV_TOOL_LABELS,
  DEV_TOOLS,
} from '../constants/tools.js';
import { getRecommendedSkillCatalog, getSkillCatalog, optionalWorkflows } from '../skills/catalog.js';
import { getMcpCatalog } from '../mcp/catalog.js';
import type { EnhancePromptDefaults } from '../core/resolve-enhance-defaults.js';
import type { EnhancePromptOptions } from '../core/cli-options.js';
import { logger } from '../utils/logger.js';


interface QualityToolOption {
  id: QualityTool;
  label: string;
  description: string;
  selected: boolean;
}

function getApplicableTools(stack: StackDetection): QualityToolOption[] {
  const tools: QualityToolOption[] = [];

  tools.push({
    id: 'eslint',
    label: 'ESLint',
    description: 'Linting for JavaScript / TypeScript',
    selected: true,
  });

  tools.push({
    id: 'prettier',
    label: 'Prettier',
    description: 'Code formatting',
    selected: true,
  });

  tools.push({
    id: 'editorconfig',
    label: 'EditorConfig',
    description: 'Cross-editor indentation & whitespace settings',
    selected: true,
  });

  if (stack.projectKind === 'frontend') {
    tools.push({
      id: 'stylelint',
      label: 'Stylelint',
      description: 'CSS / SCSS linting',
      selected: false,
    });
  }

  tools.push({
    id: 'commitlint',
    label: 'commitlint',
    description: 'Enforce conventional commit messages',
    selected: false,
  });

  return tools;
}

export async function runEnhancePrompts(
  stack: StackDetection,
  defaults?: EnhancePromptDefaults,
  options: EnhancePromptOptions = {},
): Promise<EnhanceAnswers | null> {
  const stackLabel = summarizeStack(stack);
  const applicableTools = getApplicableTools(stack);
  const hasSavedDefaults = defaults?.hasSavedDevTools ?? false;
  const defaultDevTools = defaults?.devTools ?? [];
  const hasSavedQualityDefaults = defaults?.hasSavedQualityTools ?? false;
  const defaultQualityTools = new Set(defaults?.qualityTools ?? []);
  const hasSavedSkillDefaults = defaults?.hasSavedSkills ?? false;
  const defaultSkills = new Set(defaults?.skills ?? []);
  const hasSavedMcpDefaults = defaults?.hasSavedMcpServers ?? false;
  const defaultMcpServers = new Set(defaults?.mcpServers ?? []);

  const resolvedDevTools =
    options.devTools ??
    (hasSavedDefaults && (!options.aiOnly || defaultDevTools.length) ? defaultDevTools : [DEFAULT_DEV_TOOL]);

  const resolvedQualityTools =
    options.qualityTools ??
    applicableTools
      .filter((tool) => (hasSavedQualityDefaults ? defaultQualityTools.has(tool.id) : tool.selected))
      .map((tool) => tool.id);

  const recommendedSkills = getRecommendedSkillCatalog(stack);
  const recommendedSkillIds = new Set(recommendedSkills.map((skill) => skill.id));
  const selectedAndRecommended = [
    ...recommendedSkills,
    ...getSkillCatalog().filter(
      (skill) => defaultSkills.has(skill.id) && !recommendedSkillIds.has(skill.id),
    ),
  ];
  const visibleSkills = [...selectedAndRecommended, ...optionalWorkflows(selectedAndRecommended)];
  const resolvedSkills =
    options.skills ??
    visibleSkills
      .filter((skill) => (hasSavedSkillDefaults ? defaultSkills.has(skill.id) : recommendedSkillIds.has(skill.id)))
      .map((skill) => skill.id);

  const resolvedMcpServers =
    options.mcpServers ??
    getMcpCatalog()
      .filter((server) => (hasSavedMcpDefaults ? defaultMcpServers.has(server.id) : false))
      .map((server) => server.id);

  if (options.yes) {
    if (!resolvedDevTools.length && (options.aiOnly || options.skills?.length || options.mcpServers?.length)) {
      throw new Error('Select an editor for AI configuration.');
    }

    return {
      devTools: resolvedDevTools,
      qualityTools: resolvedQualityTools,
      skills: resolvedDevTools.length ? resolvedSkills : [],
      mcpServers: resolvedDevTools.length ? resolvedMcpServers : [],
    };
  }

  logger.section(options.aiOnly ? 'Editor selection' : 'Engineering');
  const engineeringResponse = await prompts(
    [
      {
        type: options.devTools !== undefined ? null : 'multiselect',
        name: 'devTools',
        message: options.aiOnly ? `AI editors for ${stackLabel}:` : `AI editors for ${stackLabel} (deselect all to skip):`,
        choices: DEV_TOOLS.map((t) => ({
          title: DEV_TOOL_LABELS[t],
          value: t,
          selected: resolvedDevTools.includes(t),
        })),
        min: options.aiOnly ? 1 : 0,
        hint: options.aiOnly ? 'Select at least one' : 'Deselect all to skip AI configuration',
        instructions: 'Arrow keys to move, Space to toggle, Enter to continue.',
      },
      {
        type: options.qualityTools !== undefined ? null : 'multiselect',
        name: 'qualityTools',
        message: 'Code quality tools to install & configure:',
        choices: applicableTools.map((t) => ({
          title: `${t.label}: ${t.description}`,
          value: t.id,
          selected: resolvedQualityTools.includes(t.id),
        })),
        hint: 'Space to toggle, Enter to confirm',
        instructions: 'Arrow keys to move, Space to toggle, Enter to continue.',
      },
    ],
    { onCancel: () => process.exit(0) },
  );

  const devTools = (options.devTools ?? engineeringResponse.devTools ?? []) as EnhanceAnswers['devTools'];
  if (!devTools.length && (options.aiOnly || options.skills?.length || options.mcpServers?.length)) {
    throw new Error('Select an editor for AI configuration.');
  }
  if (devTools.length) logger.section('AI tooling');
  const aiResponse = await prompts(
    [
      {
        type: !devTools.length || options.skills !== undefined || visibleSkills.length === 0
          ? null
          : 'autocompleteMultiselect',
        name: 'skills',
        message: `Recommended Skills for ${stackLabel}:`,
        choices: visibleSkills.map((s) => ({
          title: s.label,
          value: s.id,
          selected: resolvedSkills.includes(s.id),
        })),
        hint: 'Matched to the detected framework; saved selections are preserved',
        instructions: 'Type to filter, Space to toggle, Enter to continue.',
      },
      {
        type: !devTools.length || options.mcpServers !== undefined ? null : 'multiselect',
        name: 'mcpServers',
        message: 'MCP servers to add:',
        choices: getMcpCatalog().map((m) => ({
          title: m.label,
          description: `${m.description} Permission: ${m.permissionLevel}; env: ${m.requiredEnv.join(', ') || 'none'}; network: ${m.requiresNetwork ? 'required' : 'no'}.`,
          value: m.id,
          selected: resolvedMcpServers.includes(m.id),
        })),
        instructions: 'Arrow keys to move, Space to toggle, Enter to continue.',
      },
    ],
    { onCancel: () => process.exit(0) },
  );


  const result: EnhanceAnswers = {
    devTools,
    qualityTools: (options.qualityTools ?? engineeringResponse.qualityTools ?? []) as EnhanceAnswers['qualityTools'],
    skills: options.skills ?? aiResponse.skills ?? [],
    mcpServers: options.mcpServers ?? aiResponse.mcpServers ?? [],
  };

  logger.summary('Ready to apply', [
    ['Editors', result.devTools.map((tool) => DEV_TOOL_LABELS[tool]).join(', ')],
    ['Quality', result.qualityTools.join(', ') || 'No changes'],
    ['Assets', `${result.skills.length} skills, ${result.mcpServers.length} MCP servers`],
  ]);
  if (options.dryRun) return result;
  const confirmation = await prompts(
    {
      type: 'confirm',
      name: 'apply',
      message: 'Apply these changes?',
      initial: true,
    },
    { onCancel: () => process.exit(0) },
  );

  return confirmation.apply ? result : null;
}
