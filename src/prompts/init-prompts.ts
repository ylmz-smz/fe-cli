import path from 'node:path';
import prompts from 'prompts';
import type { InitAnswers } from '../types/selections.js';
import type {
  AppType,
  Preset,
  ProjectProfile,
  Router,
  StateManagement,
} from '../types/project-profile.js';
import { FRAMEWORKS, ROUTERS, STATE_MANAGERS, type Framework } from '../constants/frameworks.js';
import { BUNDLERS_BY_FRAMEWORK } from '../constants/bundlers.js';
import {
  DEFAULT_DEV_TOOL,
  DEV_TOOL_LABELS,
  DEV_TOOLS,
} from '../constants/tools.js';
import { LINT_TOOLS } from '../constants/lint.js';
import { PROJECT_CAPABILITIES } from '../constants/project-capabilities.js';
import {
  APP_TYPES,
  E2E_TESTING,
  PACKAGE_MANAGERS,
  PRESETS,
  UNIT_TESTING,
} from '../core/project-profile.js';
import { getRecommendedSkillCatalog, optionalWorkflows } from '../skills/catalog.js';
import { getMcpCatalog } from '../mcp/catalog.js';
import { normalizeFeatureDomains } from '../generators/bootstrap-generator.js';
import type { InitPromptOptions } from '../core/cli-options.js';
import { logger } from '../utils/logger.js';

const PRESET_DESCRIPTIONS: Record<Preset, string> = {
  minimal: '最少工具，不生成测试与 CI',
  standard: '推荐默认，Vitest + 统一质量门禁',
  enterprise: '完整门禁，增加 Playwright 与 commitlint',
};

const APP_TYPE_LABELS: Record<AppType, string> = {
  'web-app': 'Web App',
  admin: '后台管理',
  portal: '门户',
};

function pickFirst<T>(values: readonly T[]): T {
  return values[0];
}

function defaultTesting(preset: Preset): ProjectProfile['testing'] {
  if (preset === 'minimal') return { unit: 'none', e2e: 'none' };
  return {
    unit: 'vitest',
    e2e: preset === 'enterprise' ? 'playwright' : 'none',
  };
}

function defaultLintTools(preset: Preset): InitAnswers['lintTools'] {
  return preset === 'minimal'
    ? ['eslint', 'editorconfig']
    : [...LINT_TOOLS];
}

function resolveInitAnswers(
  response: Record<string, unknown>,
  options: InitPromptOptions,
): InitAnswers {
  const preset =
    options.preset ??
    (response.preset as Preset | undefined) ??
    'standard';
  const appType =
    options.appType ??
    (response.appType as AppType | undefined) ??
    'web-app';
  const framework = options.framework ?? (response.framework as Framework | undefined) ?? pickFirst(FRAMEWORKS);
  const bundlers = BUNDLERS_BY_FRAMEWORK[framework];
  const projectName = options.projectName ?? (response.projectName as string | undefined) ?? 'fe-kit-app';
  const projectPathInput = options.projectPath ?? (response.projectPath as string | undefined) ?? `./${projectName}`;

  const router = (
    options.router ??
    (response.router as string | undefined) ??
    ROUTERS[framework]
  ) as Router;
  const stateManagement = (
    options.stateManagement ??
    (response.stateManagement as string | undefined) ??
    pickFirst(STATE_MANAGERS[framework])
  ) as StateManagement;
  const bundler = options.bundler ?? (response.bundler as InitAnswers['bundler'] | undefined) ?? pickFirst(bundlers);
  const presetTesting = defaultTesting(preset);
  const testing: ProjectProfile['testing'] = {
    unit:
      options.unitTesting ??
      (response.unitTesting as ProjectProfile['testing']['unit'] | undefined) ??
      presetTesting.unit,
    e2e:
      options.e2eTesting ??
      (response.e2eTesting as ProjectProfile['testing']['e2e'] | undefined) ??
      presetTesting.e2e,
  };

  const lintTools =
    options.lintTools ??
    (response.lintTools as InitAnswers['lintTools'] | undefined) ??
    defaultLintTools(preset);
  const devTools = options.devTools ?? (response.devTools as InitAnswers['devTools'] | undefined) ?? [DEFAULT_DEV_TOOL];
  const skills = !devTools.length ? [] :
    options.skills ??
    (response.skills as string[] | undefined) ??
    getRecommendedSkillCatalog({
      framework, router, stateManagement, appType,
      testing: testing.e2e === 'playwright' ? ['@playwright/test'] : [],
    }).map((skill) => skill.id);
  const mcpServers = options.mcpServers ?? (response.mcpServers as string[] | undefined) ?? [];
  const featureDomains =
    options.featureDomains ??
    normalizeFeatureDomains(response.featureDomainsRaw as string | string[] | undefined);

  if (!projectName.trim()) {
    throw new Error('Project name is required.');
  }

  if (!devTools.length && (options.skills?.length || options.mcpServers?.length)) {
    throw new Error('Select an editor for explicit skills or MCP servers.');
  }

  return {
    projectName,
    projectPath: path.resolve(projectPathInput),
    framework,
    router,
    stateManagement,
    bundler,
    lintTools,
    devTools,
    skills,
    mcpServers,
    featureDomains,
    preset,
    appType,
    testing,
    packageManager:
      options.packageManager ??
      (response.packageManager as InitAnswers['packageManager'] | undefined) ??
      'pnpm',
    install: options.install ?? (response.install as boolean | undefined) ?? true,
    gitInit: options.gitInit ?? (response.gitInit as boolean | undefined) ?? false,
    gitCommit: options.gitCommit ?? (response.gitCommit as boolean | undefined) ?? false,
    gitMessage: options.gitMessage ?? (response.gitMessage as string | undefined),
  };
}

function majorDependencies(answers: InitAnswers): string {
  const dependencies =
    answers.framework === 'vue'
      ? ['vue']
      : answers.framework === 'next'
        ? ['next', 'react', 'react-dom']
        : ['react', 'react-dom'];

  if (answers.router === 'vue-router') dependencies.push('vue-router');
  if (answers.router === 'react-router') dependencies.push('react-router-dom');
  if (answers.stateManagement === 'redux-toolkit') {
    dependencies.push('@reduxjs/toolkit', 'react-redux');
  } else if (answers.stateManagement !== 'none') {
    dependencies.push(answers.stateManagement);
  }
  if (answers.testing?.unit === 'vitest') dependencies.push('vitest');
  if (answers.testing?.e2e === 'playwright') dependencies.push('@playwright/test');

  return dependencies.join(', ');
}

function logInitPlan(answers: InitAnswers, dryRun: boolean): void {
  const install = answers.install ?? true;
  const git = answers.gitInit
    ? answers.gitCommit ? 'init + initial commit' : 'init'
    : 'disabled';

  logger.summary(dryRun ? 'Dry-run plan' : 'Ready to create', [
    ['Project', `${answers.projectName} → ${answers.projectPath}`],
    ['Intent', `${APP_TYPE_LABELS[answers.appType ?? 'web-app']} / ${answers.preset ?? 'standard'}`],
    ['Stack', `${answers.framework} + ${answers.bundler}; ${answers.router}; ${answers.stateManagement}`],
    ['Testing', `${answers.testing?.unit ?? 'none'} / ${answers.testing?.e2e ?? 'none'}`],
    ['Dependencies', majorDependencies(answers)],
    ['AI targets', answers.devTools.map((tool) => DEV_TOOL_LABELS[tool]).join(', ') || 'Disabled'],
    ['AI assets', `${answers.skills.length} skills, ${answers.mcpServers.length} MCP servers`],
    ['Delivery', `${answers.packageManager}; install ${install ? 'yes' : 'no'}; git ${git}`],
  ]);
}

export async function runInitPrompts(options: InitPromptOptions = {}): Promise<InitAnswers | null> {
  let cancelled = false;
  const onCancel = (): false => {
    cancelled = true;
    return false;
  };

  if (options.yes) {
    const answers = resolveInitAnswers({}, options);
    logInitPlan(answers, options.dryRun ?? false);
    return answers;
  }

  logger.section('Project');
  const projectResponse = await prompts(
    [
      {
        type: options.projectName !== undefined ? null : 'text',
        name: 'projectName',
        message: 'Project name:',
        validate: (v: string) => (v.trim() ? true : 'Project name is required'),
      },
      {
        type: options.projectPath !== undefined ? null : 'text',
        name: 'projectPath',
        message: 'Project path:',
        initial: (prev: string | undefined) => `./${options.projectName ?? prev ?? 'fe-kit-app'}`,
        format: (v: string) => path.resolve(v),
      },
    ],
    { onCancel },
  );
  if (cancelled) return null;

  logger.section('Intent');
  const intentResponse = await prompts(
    [
      {
        type: options.appType !== undefined ? null : 'select',
        name: 'appType',
        message: 'Application type:',
        choices: APP_TYPES.map((type) => ({
          title: APP_TYPE_LABELS[type],
          value: type,
        })),
      },
      {
        type: options.preset !== undefined ? null : 'select',
        name: 'preset',
        message: 'Engineering preset:',
        initial: PRESETS.indexOf('standard'),
        choices: PRESETS.map((preset) => ({
          title: `${preset[0].toUpperCase()}${preset.slice(1)} — ${PRESET_DESCRIPTIONS[preset]}`,
          value: preset,
        })),
      },
    ],
    { onCancel },
  );
  if (cancelled) return null;

  logger.section('Stack');
  const stackResponse = await prompts(
    [
      {
        type: options.framework !== undefined ? null : 'select',
        name: 'framework',
        message: 'Frontend framework:',
        choices: FRAMEWORKS.map((framework) => ({
          title: framework.charAt(0).toUpperCase() + framework.slice(1),
          value: framework,
        })),
      },
      {
        type: options.bundler !== undefined ? null : 'select',
        name: 'bundler',
        message: 'Build tool:',
        choices: (_prev: unknown, answers: Record<string, unknown>) => {
          const framework = options.framework ?? (answers.framework as Framework);
          return BUNDLERS_BY_FRAMEWORK[framework].map((bundler) => ({
            title: bundler.charAt(0).toUpperCase() + bundler.slice(1),
            value: bundler,
          }));
        },
      },
    ],
    { onCancel },
  );
  if (cancelled) return null;

  const framework =
    options.framework ??
    (stackResponse.framework as Framework | undefined) ??
    pickFirst(FRAMEWORKS);
  const preset =
    options.preset ??
    (intentResponse.preset as Preset | undefined) ??
    'standard';
  const presetTesting = defaultTesting(preset);

  logger.section('Capabilities');
  const capabilityResponse = await prompts(
    [
      {
        type: options.router !== undefined ? null : 'select',
        name: 'router',
        message: 'Router:',
        choices: PROJECT_CAPABILITIES[framework].routers.map((router) => ({
          title: router,
          value: router,
        })),
      },
      {
        type: options.stateManagement !== undefined ? null : 'select',
        name: 'stateManagement',
        message: 'State management:',
        choices: PROJECT_CAPABILITIES[framework].stateManagement.map((state) => ({
          title: state,
          value: state,
        })),
      },
      {
        type: options.unitTesting !== undefined ? null : 'select',
        name: 'unitTesting',
        message: 'Unit testing:',
        initial: UNIT_TESTING.indexOf(presetTesting.unit),
        choices: UNIT_TESTING.map((testing) => ({ title: testing, value: testing })),
      },
      {
        type: options.e2eTesting !== undefined ? null : 'select',
        name: 'e2eTesting',
        message: 'End-to-end testing:',
        initial: E2E_TESTING.indexOf(presetTesting.e2e),
        choices: E2E_TESTING.map((testing) => ({ title: testing, value: testing })),
      },
    ],
    { onCancel },
  );
  if (cancelled) return null;

  logger.section('AI tooling');
  const toolResponse = await prompts(
    {
      type: options.devTools !== undefined ? null : 'multiselect',
      name: 'devTools',
      message: 'AI editors to configure (deselect all to disable AI):',
      choices: DEV_TOOLS.map((tool) => ({
        title: DEV_TOOL_LABELS[tool],
        value: tool,
        selected: tool === DEFAULT_DEV_TOOL,
      })),
      hint: 'Deselect all to skip AI configuration',
      instructions: 'Arrow keys to move, Space to toggle, Enter to continue.',
    },
    { onCancel },
  );
  if (cancelled) return null;

  const router =
    options.router ??
    (capabilityResponse.router as Router | undefined) ??
    ROUTERS[framework] as Router;
  const stateManagement =
    options.stateManagement ??
    (capabilityResponse.stateManagement as StateManagement | undefined) ??
    pickFirst(STATE_MANAGERS[framework]) as StateManagement;
  const aiEnabled = (options.devTools ?? toolResponse.devTools)?.length > 0;
  const recommendedSkills = getRecommendedSkillCatalog({
    appType: options.appType ?? intentResponse.appType,
    testing: (options.e2eTesting ?? capabilityResponse.e2eTesting ?? presetTesting.e2e) === 'playwright' ? ['@playwright/test'] : [],
    framework,
    router,
    stateManagement,
  });

  logger.section('Advanced');
  const advancedResponse = await prompts(
    [
      {
        type: options.lintTools !== undefined ? null : 'multiselect',
        name: 'lintTools',
        message: 'Code quality tools:',
        choices: LINT_TOOLS.map((tool) => ({
          title: tool,
          value: tool,
          selected: defaultLintTools(preset).includes(tool),
        })),
        instructions: 'Arrow keys to move, Space to toggle, Enter to continue.',
      },
      {
        type: !aiEnabled || options.skills !== undefined ? null : 'autocompleteMultiselect',
        name: 'skills',
        message: `Recommended Skills for ${framework}:`,
        choices: [...recommendedSkills, ...optionalWorkflows(recommendedSkills)].map((skill) => ({
          title: skill.label,
          value: skill.id,
          selected: recommendedSkills.includes(skill),
        })),
        hint: 'Matched to the selected framework and capabilities',
        instructions: 'Type to filter, Space to toggle, Enter to continue.',
      },
      {
        type: !aiEnabled || options.mcpServers !== undefined ? null : 'multiselect',
        name: 'mcpServers',
        message: 'MCP servers to enable:',
        choices: getMcpCatalog().map((server) => ({
          title: server.label,
          description: `${server.description} Permission: ${server.permissionLevel}; env: ${server.requiredEnv.join(', ') || 'none'}; network: ${server.requiresNetwork ? 'required' : 'no'}.`,
          value: server.id,
          selected: false,
        })),
        instructions: 'Arrow keys to move, Space to toggle, Enter to continue.',
      },
      {
        type: options.featureDomains !== undefined ? null : 'text',
        name: 'featureDomainsRaw',
        message: 'Feature domains (comma-separated, optional):',
        hint: 'Example: auth, dashboard, reporting',
      },
    ],
    { onCancel },
  );
  if (cancelled) return null;

  logger.section('Delivery');
  const deliveryResponse = await prompts(
    [
      {
        type: options.packageManager !== undefined ? null : 'select',
        name: 'packageManager',
        message: 'Package manager:',
        choices: PACKAGE_MANAGERS.map((manager) => ({ title: manager, value: manager })),
      },
      {
        type: options.install !== undefined ? null : 'confirm',
        name: 'install',
        message: 'Install dependencies after generation?',
        initial: true,
      },
      {
        type: options.gitInit !== undefined ? null : 'confirm',
        name: 'gitInit',
        message: 'Initialize a Git repository?',
        initial: false,
      },
      {
        type: (_prev: unknown, values: Record<string, unknown>) =>
          options.gitCommit !== undefined || !(options.gitInit ?? values.gitInit)
            ? null
            : 'confirm',
        name: 'gitCommit',
        message: 'Create an initial commit?',
        initial: true,
      },
      {
        type: (_prev: unknown, values: Record<string, unknown>) =>
          options.gitMessage !== undefined || !(options.gitCommit ?? values.gitCommit)
            ? null
            : 'text',
        name: 'gitMessage',
        message: 'Initial commit message:',
        initial: 'chore: initialize project with fe-kit',
      },
    ],
    { onCancel },
  );
  if (cancelled) return null;

  const answers = resolveInitAnswers(
    {
      ...projectResponse,
      ...intentResponse,
      ...stackResponse,
      ...capabilityResponse,
      ...toolResponse,
      ...advancedResponse,
      ...deliveryResponse,
    },
    options,
  );
  logInitPlan(answers, options.dryRun ?? false);

  if (options.dryRun) return answers;

  const confirmation = await prompts(
    {
      type: 'confirm',
      name: 'create',
      message: 'Create this project?',
      initial: true,
    },
    { onCancel },
  );

  return cancelled || !confirmation.create ? null : answers;
}
