import type { Framework } from '../constants/frameworks.js';
import { FRAMEWORKS } from '../constants/frameworks.js';
import type { Bundler } from '../constants/bundlers.js';
import { BUNDLERS } from '../constants/bundlers.js';
import type { DevToolId } from '../constants/tools.js';
import { DEV_TOOLS } from '../constants/tools.js';
import type { LintTool, QualityTool } from '../constants/lint.js';
import { LINT_TOOLS, QUALITY_TOOLS } from '../constants/lint.js';
import { getSkillCatalog } from '../skills/catalog.js';
import { getMcpCatalog } from '../mcp/catalog.js';
import type {
  AppType,
  PackageManager,
  Preset,
  ProjectProfile,
  Router,
  StateManagement,
} from '../types/project-profile.js';
import { PROJECT_CAPABILITIES } from '../constants/project-capabilities.js';
import {
  APP_TYPES,
  E2E_TESTING,
  PACKAGE_MANAGERS,
  PRESETS,
  UNIT_TESTING,
} from './project-profile.js';

interface AiOptions {
  acp?: boolean;
  provider?: string;
  ai?: boolean;
  devTools?: string[];
  skills?: string[];
  mcpServers?: string[];
}

function validateAiOptions(options: AiOptions): void {
  if (options.provider !== undefined && !options.provider.trim()) {
    throw new Error('Provide a non-empty provider ID.');
  }
  if (options.ai === false && (options.acp || options.provider || options.devTools?.length || options.skills?.length || options.mcpServers?.length)) {
    throw new Error('--no-ai cannot be combined with AI targets, providers, skills or MCP servers.');
  }
}

export interface InitCommandOptions extends AiOptions {
  projectName?: string;
  projectPath?: string;
  framework?: string;
  router?: string;
  stateManagement?: string;
  bundler?: string;
  lintTools?: string[];
  featureDomains?: string[];
  preset?: string;
  appType?: string;
  unitTesting?: string;
  e2eTesting?: string;
  yes?: boolean;
  dryRun?: boolean;
  install?: boolean | string;
  packageManager?: string;
  gitInit?: boolean | string;
  gitCommit?: boolean | string;
  gitMessage?: string;
}

export interface InitPromptOptions {
  projectName?: string;
  projectPath?: string;
  framework?: Framework;
  router?: Router;
  stateManagement?: StateManagement;
  bundler?: Bundler;
  lintTools?: LintTool[];
  devTools?: DevToolId[];
  skills?: string[];
  mcpServers?: string[];
  featureDomains?: string[];
  preset?: Preset;
  appType?: AppType;
  unitTesting?: ProjectProfile['testing']['unit'];
  e2eTesting?: ProjectProfile['testing']['e2e'];
  yes?: boolean;
  dryRun?: boolean;
  install?: boolean;
  packageManager?: PackageManager;
  gitInit?: boolean;
  gitCommit?: boolean;
  gitMessage?: string;
}

export interface EnhanceCommandOptions extends AiOptions {
  aiOnly?: boolean;
  dryRun?: boolean;
  qualityTools?: string[];
  yes?: boolean;
}

export interface EnhancePromptOptions {
  aiOnly?: boolean;
  dryRun?: boolean;
  devTools?: DevToolId[];
  qualityTools?: QualityTool[];
  skills?: string[];
  mcpServers?: string[];
  yes?: boolean;
}

const FRAMEWORK_SET = new Set<string>(FRAMEWORKS);
const BUNDLER_SET = new Set<string>(BUNDLERS);
const ROUTER_SET = new Set<string>(
  Object.values(PROJECT_CAPABILITIES).flatMap(({ routers }) => routers),
);
const DEV_TOOL_SET = new Set<string>(DEV_TOOLS);
const LINT_TOOL_SET = new Set<string>(LINT_TOOLS);
const QUALITY_TOOL_SET = new Set<string>(QUALITY_TOOLS);
const PACKAGE_MANAGER_SET = new Set<string>(PACKAGE_MANAGERS);
const PRESET_SET = new Set<string>(PRESETS);
const APP_TYPE_SET = new Set<string>(APP_TYPES);
const UNIT_TESTING_SET = new Set<string>(UNIT_TESTING);
const E2E_TESTING_SET = new Set<string>(E2E_TESTING);

function formatList(values: readonly string[]): string {
  return values.join(', ');
}

function toUnique(values: string[] | undefined): string[] | undefined {
  if (!values) return undefined;
  const cleaned = values
    .map((v) => v.trim())
    .filter(Boolean);
  return [...new Set(cleaned)];
}

function assertEnumValue(value: string | undefined, validSet: Set<string>, label: string): string | undefined {
  if (!value) return undefined;
  if (!validSet.has(value)) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
  return value;
}

function assertEnumList(values: string[] | undefined, validSet: Set<string>, label: string): string[] | undefined {
  const unique = toUnique(values);
  if (!unique) return undefined;

  const invalid = unique.filter((v) => !validSet.has(v));
  if (invalid.length > 0) {
    throw new Error(`Invalid ${label}: ${invalid.join(', ')}`);
  }

  return unique;
}

function validateFrameworkLinkage(
  framework: Framework | undefined,
  router: string | undefined,
  stateManagement: string | undefined,
  bundler: Bundler | undefined,
): void {
  if (!framework) return;

  const capabilities = PROJECT_CAPABILITIES[framework];

  if (router && !capabilities.routers.includes(router as Router)) {
    throw new Error(
      `Invalid router for framework ${framework}: ${router}. Allowed: ${formatList(capabilities.routers)}.`,
    );
  }

  if (
    stateManagement &&
    !capabilities.stateManagement.includes(stateManagement as StateManagement)
  ) {
    throw new Error(
      `Invalid stateManagement for framework ${framework}: ${stateManagement}. Allowed: ${formatList(capabilities.stateManagement)}.`,
    );
  }

  if (bundler && !capabilities.bundlers.includes(bundler)) {
    throw new Error(
      `Invalid bundler for framework ${framework}: ${bundler}. Allowed: ${formatList(capabilities.bundlers)}.`,
    );
  }
}

function validateIds(ids: string[] | undefined, validSet: Set<string>, label: string): string[] | undefined {
  if (!ids) return undefined;
  const invalid = ids.filter((id) => !validSet.has(id));
  if (invalid.length > 0) {
    throw new Error(`Invalid ${label}: ${invalid.join(', ')}`);
  }
  return ids;
}

function parseBooleanOption(value: boolean | string | undefined, label: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'boolean') return value;

  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;

  throw new Error(`Invalid ${label}: ${value}. Use true/false.`);
}

export function normalizeInitCommandOptions(options: InitCommandOptions): InitPromptOptions {
  const framework = assertEnumValue(options.framework, FRAMEWORK_SET, `framework (allowed: ${formatList(FRAMEWORKS)})`) as Framework | undefined;
  const bundler = assertEnumValue(options.bundler, BUNDLER_SET, `bundler (allowed: ${formatList(BUNDLERS)})`) as Bundler | undefined;
  const router = assertEnumValue(options.router, ROUTER_SET, 'router') as Router | undefined;

  const lintTools = assertEnumList(options.lintTools, LINT_TOOL_SET, 'lintTools') as LintTool[] | undefined;
  validateAiOptions(options);
  const devTools = assertEnumList(options.ai === false ? [] : options.devTools, DEV_TOOL_SET, 'devTools') as DevToolId[] | undefined;
  const skillIds = validateIds(toUnique(options.skills), new Set(getSkillCatalog().map((s) => s.id)), 'skills');
  const mcpIds = validateIds(toUnique(options.mcpServers), new Set(getMcpCatalog().map((m) => m.id)), 'mcpServers');
  const packageManager = assertEnumValue(
    options.packageManager,
    PACKAGE_MANAGER_SET,
    `packageManager (allowed: ${formatList(PACKAGE_MANAGERS)})`,
  ) as PackageManager | undefined;
  const preset = assertEnumValue(
    options.preset,
    PRESET_SET,
    `preset (allowed: ${formatList(PRESETS)})`,
  ) as Preset | undefined;
  const appType = assertEnumValue(
    options.appType,
    APP_TYPE_SET,
    `appType (allowed: ${formatList(APP_TYPES)})`,
  ) as AppType | undefined;
  const unitTesting = assertEnumValue(
    options.unitTesting,
    UNIT_TESTING_SET,
    `unitTesting (allowed: ${formatList(UNIT_TESTING)})`,
  ) as ProjectProfile['testing']['unit'] | undefined;
  const e2eTesting = assertEnumValue(
    options.e2eTesting,
    E2E_TESTING_SET,
    `e2eTesting (allowed: ${formatList(E2E_TESTING)})`,
  ) as ProjectProfile['testing']['e2e'] | undefined;

  const stateCandidates = toUnique(options.stateManagement ? [options.stateManagement] : undefined);
  const stateManagement = stateCandidates?.[0] as StateManagement | undefined;
  validateFrameworkLinkage(framework, router, stateManagement, bundler);

  return {
    projectName: options.projectName?.trim() || undefined,
    projectPath: options.projectPath?.trim() || undefined,
    framework,
    router,
    stateManagement,
    bundler,
    lintTools,
    devTools,
    skills: skillIds,
    mcpServers: mcpIds,
    featureDomains: toUnique(options.featureDomains),
    preset,
    appType,
    unitTesting,
    e2eTesting,
    yes: options.yes,
    dryRun: options.dryRun,
    install: parseBooleanOption(options.install, 'install'),
    packageManager,
    gitInit: parseBooleanOption(options.gitInit, 'gitInit'),
    gitCommit: parseBooleanOption(options.gitCommit, 'gitCommit'),
    gitMessage: options.gitMessage,
  };
}

export function normalizeEnhanceCommandOptions(options: EnhanceCommandOptions): EnhancePromptOptions {
  validateAiOptions(options);
  const devTools = assertEnumList(options.ai === false ? [] : options.devTools, DEV_TOOL_SET, 'devTools') as DevToolId[] | undefined;
  if (options.aiOnly && (options.ai === false || options.qualityTools?.length)) {
    throw new Error('AI-only mode cannot configure engineering tools or disable AI.');
  }
  const qualityTools = assertEnumList(options.aiOnly ? [] : options.qualityTools, QUALITY_TOOL_SET, 'qualityTools') as QualityTool[] | undefined;
  const skillIds = validateIds(toUnique(options.skills), new Set(getSkillCatalog().map((s) => s.id)), 'skills');
  const mcpIds = validateIds(toUnique(options.mcpServers), new Set(getMcpCatalog().map((m) => m.id)), 'mcpServers');

  return {
    devTools,
    aiOnly: options.aiOnly,
    dryRun: options.dryRun,
    qualityTools,
    skills: skillIds,
    mcpServers: mcpIds,
    yes: options.yes,
  };
}
