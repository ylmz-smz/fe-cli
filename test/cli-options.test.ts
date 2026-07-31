import test from 'node:test';
import assert from 'node:assert/strict';
import prompts from 'prompts';
import { normalizeInitCommandOptions, normalizeEnhanceCommandOptions } from '../src/core/cli-options.js';
import { runInitPrompts } from '../src/prompts/init-prompts.js';

test('normalizeInitCommandOptions keeps valid values', () => {
  const normalized = normalizeInitCommandOptions({
    projectName: 'demo-app',
    framework: 'react',
    router: 'react-router',
    stateManagement: 'zustand',
    bundler: 'vite',
    lintTools: ['eslint', 'prettier'],
    devTools: ['vscode', 'cursor'],
    skills: [],
    mcpServers: [],
    featureDomains: ['auth', 'dashboard'],
    yes: true,
  });

  assert.equal(normalized.framework, 'react');
  assert.equal(normalized.router, 'react-router');
  assert.equal(normalized.stateManagement, 'zustand');
  assert.deepEqual(normalized.devTools, ['vscode', 'cursor']);
  assert.deepEqual(normalized.featureDomains, ['auth', 'dashboard']);
});

test('normalizeInitCommandOptions rejects invalid router/framework pair', () => {
  assert.throws(
    () => {
      normalizeInitCommandOptions({ framework: 'vue', router: 'react-router' });
    },
    /Invalid router for framework vue/,
  );
});

test('normalizeInitCommandOptions accepts projects without router or global state', () => {
  const normalized = normalizeInitCommandOptions({
    framework: 'react',
    router: 'none',
    stateManagement: 'none',
  });

  assert.equal(normalized.router, 'none');
  assert.equal(normalized.stateManagement, 'none');
});

test('normalizeInitCommandOptions keeps Next App Router mandatory', () => {
  assert.throws(
    () => {
      normalizeInitCommandOptions({ framework: 'next', router: 'none' });
    },
    /Invalid router for framework next/,
  );
});

test('normalizeInitCommandOptions rejects invalid bundler/framework pair', () => {
  assert.throws(
    () => {
      normalizeInitCommandOptions({ framework: 'next', bundler: 'vite' });
    },
    /Invalid bundler for framework next/,
  );
});

test('normalizeEnhanceCommandOptions rejects invalid quality tool', () => {
  assert.throws(
    () => {
      normalizeEnhanceCommandOptions({ qualityTools: ['eslint', 'bad-tool'] });
    },
    /Invalid qualityTools/,
  );
});

test('normalizeInitCommandOptions parses stage2 flags', () => {
  const normalized = normalizeInitCommandOptions({
    appType: 'admin',
    preset: 'enterprise',
    unitTesting: 'vitest',
    e2eTesting: 'playwright',
    dryRun: true,
    install: 'false',
    packageManager: 'pnpm',
    gitInit: 'true',
    gitCommit: true,
    gitMessage: 'chore: initial commit',
  });

  assert.equal(normalized.appType, 'admin');
  assert.equal(normalized.preset, 'enterprise');
  assert.equal(normalized.unitTesting, 'vitest');
  assert.equal(normalized.e2eTesting, 'playwright');
  assert.equal(normalized.dryRun, true);
  assert.equal(normalized.install, false);
  assert.equal(normalized.packageManager, 'pnpm');
  assert.equal(normalized.gitInit, true);
  assert.equal(normalized.gitCommit, true);
  assert.equal(normalized.gitMessage, 'chore: initial commit');
});

test('normalizeInitCommandOptions rejects invalid package manager', () => {
  assert.throws(
    () => {
      normalizeInitCommandOptions({ packageManager: 'foo' });
    },
    /Invalid packageManager/,
  );
});

test('runInitPrompts defaults to Qoder in non-interactive mode', async () => {
  const result = await runInitPrompts({
    projectName: 'demo-app',
    projectPath: '/tmp/demo-app',
    yes: true,
  });

  assert.ok(result);
  assert.deepEqual(result.devTools, ['qoder']);
  assert.deepEqual(result.skills, [
    'design-taste-frontend',
    'vue-best-practices',
    'vue-router-best-practices',
    'vue-pinia-best-practices',
  ]);
});

test('runInitPrompts supports the complete interactive flow', async () => {
  prompts.inject([
    'interactive-app',
    '/tmp/interactive-app',
    'admin',
    'enterprise',
    'react',
    'vite',
    'react-router',
    'zustand',
    'vitest',
    'playwright',
    ['qoder'],
    ['eslint', 'prettier'],
    [],
    [],
    'auth, reporting',
    'pnpm',
    false,
    false,
    true,
  ]);

  const result = await runInitPrompts();

  assert.ok(result);
  assert.equal(result.appType, 'admin');
  assert.equal(result.preset, 'enterprise');
  assert.deepEqual(result.testing, { unit: 'vitest', e2e: 'playwright' });
  assert.deepEqual(result.featureDomains, ['auth', 'reporting']);
  assert.equal(result.install, false);
  assert.equal(result.gitInit, false);
});

test('runInitPrompts keeps explicit values in mixed mode', async () => {
  prompts.inject(['portal', true]);

  const result = await runInitPrompts({
    projectName: 'mixed-app',
    projectPath: '/tmp/mixed-app',
    preset: 'minimal',
    framework: 'next',
    router: 'next-app-router',
    stateManagement: 'none',
    bundler: 'next',
    unitTesting: 'vitest',
    e2eTesting: 'none',
    lintTools: ['eslint'],
    devTools: ['qoder'],
    skills: [],
    mcpServers: [],
    featureDomains: [],
    packageManager: 'npm',
    install: false,
    gitInit: false,
  });

  assert.ok(result);
  assert.equal(result.appType, 'portal');
  assert.equal(result.preset, 'minimal');
  assert.deepEqual(result.testing, { unit: 'vitest', e2e: 'none' });
  assert.deepEqual(result.lintTools, ['eslint']);
  assert.equal(result.packageManager, 'npm');
});
