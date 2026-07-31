import type { Bundler } from '../constants/bundlers.js';
import { DEV_TOOLS } from '../constants/tools.js';
import { FRAMEWORKS, type Framework } from '../constants/frameworks.js';
import {
  PROJECT_CAPABILITIES,
  type FrameworkCapabilities,
} from '../constants/project-capabilities.js';
import type { LintTool } from '../constants/lint.js';
import type { InitAnswers } from '../types/selections.js';
import type {
  AppType,
  PackageManager,
  Preset,
  ProjectProfile,
  Router,
  StateManagement,
} from '../types/project-profile.js';

export { PROJECT_CAPABILITIES, type FrameworkCapabilities };

export const PRESETS = ['minimal', 'standard', 'enterprise'] as const;
export const APP_TYPES = ['web-app', 'admin', 'portal'] as const;
export const PACKAGE_MANAGERS = ['pnpm', 'npm', 'yarn', 'bun'] as const;
export const UNIT_TESTING = ['none', 'vitest'] as const;
export const E2E_TESTING = ['none', 'playwright'] as const;
const DEV_TOOL_SET = new Set<string>(DEV_TOOLS);

function includes<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && values.includes(value as T);
}

function assertString(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Invalid ProjectProfile ${label}.`);
  }
}

function assertStringArray(value: unknown, label: string): asserts value is string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`Invalid ProjectProfile ${label}.`);
  }
}

function assertBooleanRecord(
  value: unknown,
  keys: readonly string[],
  label: string,
): asserts value is Record<string, boolean> {
  if (
    !value ||
    typeof value !== 'object' ||
    keys.some((key) => typeof (value as Record<string, unknown>)[key] !== 'boolean')
  ) {
    throw new Error(`Invalid ProjectProfile ${label}.`);
  }
}

export function validateProjectProfile(profile: ProjectProfile): void {
  if (profile.schemaVersion !== 2) {
    throw new Error(`Unsupported ProjectProfile schemaVersion: ${profile.schemaVersion}.`);
  }

  assertString(profile.projectName, 'projectName');
  assertString(profile.nodeTarget, 'nodeTarget');

  if (!includes(FRAMEWORKS, profile.framework)) {
    throw new Error(`Invalid ProjectProfile framework: ${String(profile.framework)}.`);
  }
  if (!includes(PRESETS, profile.preset)) {
    throw new Error(`Invalid ProjectProfile preset: ${String(profile.preset)}.`);
  }
  if (!includes(APP_TYPES, profile.appType)) {
    throw new Error(`Invalid ProjectProfile appType: ${String(profile.appType)}.`);
  }
  if (!includes(PACKAGE_MANAGERS, profile.packageManager)) {
    throw new Error(`Invalid ProjectProfile packageManager: ${String(profile.packageManager)}.`);
  }

  const capabilities = PROJECT_CAPABILITIES[profile.framework];
  if (!capabilities.bundlers.includes(profile.bundler)) {
    throw new Error(`Invalid bundler for ${profile.framework}: ${profile.bundler}.`);
  }
  if (!capabilities.routers.includes(profile.router)) {
    throw new Error(`Invalid router for ${profile.framework}: ${profile.router}.`);
  }
  if (!capabilities.stateManagement.includes(profile.stateManagement)) {
    throw new Error(
      `Invalid stateManagement for ${profile.framework}: ${profile.stateManagement}.`,
    );
  }

  if (
    !profile.testing ||
    !includes(UNIT_TESTING, profile.testing.unit) ||
    !includes(E2E_TESTING, profile.testing.e2e)
  ) {
    throw new Error('Invalid ProjectProfile testing.');
  }

  assertBooleanRecord(
    profile.quality,
    ['eslint', 'stylelint', 'prettier', 'editorconfig', 'commitlint'],
    'quality',
  );

  if (!profile.ai || typeof profile.ai !== 'object') {
    throw new Error('Invalid ProjectProfile ai.');
  }
  assertStringArray(profile.ai.devTools, 'ai.devTools');
  assertStringArray(profile.ai.skills, 'ai.skills');
  assertStringArray(profile.ai.mcpServers, 'ai.mcpServers');
  if (profile.ai.devTools.some((tool) => !DEV_TOOL_SET.has(tool))) {
    throw new Error('Invalid ProjectProfile ai.devTools.');
  }
  assertStringArray(profile.featureDomains, 'featureDomains');
}

function lintToolsToQuality(lintTools: readonly string[]): ProjectProfile['quality'] {
  const enabled = new Set(lintTools);
  return {
    eslint: enabled.has('eslint'),
    stylelint: enabled.has('stylelint'),
    prettier: enabled.has('prettier'),
    editorconfig: enabled.has('editorconfig'),
    commitlint: false,
  };
}

function qualityToLintTools(quality: ProjectProfile['quality']): LintTool[] {
  return (['eslint', 'stylelint', 'prettier', 'editorconfig'] as const).filter(
    (tool) => quality[tool],
  );
}

export function createProjectProfile(answers: InitAnswers): ProjectProfile {
  const preset = answers.preset ?? 'standard';
  const profile: ProjectProfile = {
    schemaVersion: 2,
    projectName: answers.projectName,
    framework: answers.framework,
    bundler: answers.bundler,
    router: answers.router,
    stateManagement: answers.stateManagement,
    preset,
    appType: answers.appType ?? 'web-app',
    packageManager: answers.packageManager ?? 'pnpm',
    nodeTarget: answers.nodeTarget ?? '>=20.19.0',
    testing:
      answers.testing ??
      (preset === 'minimal'
        ? { unit: 'none', e2e: 'none' }
        : {
            unit: 'vitest',
            e2e: preset === 'enterprise' ? 'playwright' : 'none',
          }),
    quality: answers.quality ?? {
      ...lintToolsToQuality(answers.lintTools),
      commitlint: preset === 'enterprise',
    },
    ai: {
      devTools: [...answers.devTools],
      skills: [...answers.skills],
      mcpServers: [...answers.mcpServers],
    },
    featureDomains: [...answers.featureDomains],
  };

  validateProjectProfile(profile);
  return profile;
}

export function projectProfileToInitAnswers(
  profile: ProjectProfile,
  projectPath: string,
): InitAnswers {
  validateProjectProfile(profile);

  return {
    projectName: profile.projectName,
    projectPath,
    framework: profile.framework,
    router: profile.router,
    stateManagement: profile.stateManagement,
    bundler: profile.bundler,
    lintTools: qualityToLintTools(profile.quality),
    devTools: [...profile.ai.devTools],
    skills: [...profile.ai.skills],
    mcpServers: [...profile.ai.mcpServers],
    featureDomains: [...profile.featureDomains],
    preset: profile.preset,
    appType: profile.appType,
    packageManager: profile.packageManager,
    nodeTarget: profile.nodeTarget,
    testing: profile.testing,
    quality: profile.quality,
  };
}

interface ParseProfileSelections {
  devTools?: unknown;
  skills?: unknown;
  mcpServers?: unknown;
}

function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Invalid ProjectProfile ${label}.`);
  }
  return value as Record<string, unknown>;
}

function legacyRouter(framework: Framework, value: unknown): Router {
  if (framework === 'next') return 'next-app-router';
  return (typeof value === 'string' && value ? value : 'none') as Router;
}

export function parseProjectProfile(
  input: unknown,
  selections: ParseProfileSelections = {},
): ProjectProfile {
  const meta = objectValue(input, 'metadata');
  if (meta.schemaVersion !== undefined && meta.schemaVersion !== 1 && meta.schemaVersion !== 2) {
    throw new Error(`Unsupported ProjectProfile schemaVersion: ${String(meta.schemaVersion)}.`);
  }
  const framework = meta.framework as Framework;
  if (!includes(FRAMEWORKS, framework)) {
    throw new Error(`Invalid ProjectProfile framework: ${String(meta.framework)}.`);
  }

  const quality =
    meta.schemaVersion === 2 && meta.quality
      ? (meta.quality as ProjectProfile['quality'])
      : lintToolsToQuality(Array.isArray(meta.lintTools) ? (meta.lintTools as string[]) : []);
  const testing =
    meta.schemaVersion === 2 && meta.testing
      ? (meta.testing as ProjectProfile['testing'])
      : { unit: 'none' as const, e2e: 'none' as const };
  const savedAi =
    meta.schemaVersion === 2 && meta.ai && typeof meta.ai === 'object'
      ? (meta.ai as Record<string, unknown>)
      : {};

  const profile: ProjectProfile = {
    schemaVersion: 2,
    projectName: String(meta.projectName ?? meta.name ?? ''),
    framework,
    bundler: (meta.bundler ?? (framework === 'next' ? 'next' : 'vite')) as Bundler,
    router: legacyRouter(framework, meta.router),
    stateManagement: (typeof meta.stateManagement === 'string' && meta.stateManagement
      ? meta.stateManagement
      : 'none') as StateManagement,
    preset: (meta.schemaVersion === 2 ? meta.preset : 'standard') as Preset,
    appType: (meta.schemaVersion === 2 ? meta.appType : 'web-app') as AppType,
    packageManager: (meta.schemaVersion === 2 ? meta.packageManager : 'pnpm') as PackageManager,
    nodeTarget: String(meta.schemaVersion === 2 ? (meta.nodeTarget ?? '') : '>=20.19.0'),
    testing,
    quality,
    ai: {
      devTools: (selections.devTools ?? savedAi.devTools ?? []) as ProjectProfile['ai']['devTools'],
      skills: (selections.skills ?? savedAi.skills ?? []) as string[],
      mcpServers: (selections.mcpServers ?? savedAi.mcpServers ?? []) as string[],
    },
    featureDomains: (meta.featureDomains ?? []) as string[],
  };

  validateProjectProfile(profile);
  return profile;
}
