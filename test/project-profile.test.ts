import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';
import { BUNDLERS } from '../src/constants/bundlers.js';
import {
  PROJECT_CAPABILITIES,
  parseProjectProfile,
  validateProjectProfile,
} from '../src/core/project-profile.js';
import { loadRuleSources } from '../src/core/rule-writers.js';
import { initializeProject } from '../src/commands/init.js';
import type { ProjectProfile, Router, StateManagement } from '../src/types/project-profile.js';

const ALL_ROUTERS: Router[] = ['none', 'react-router', 'vue-router', 'next-app-router'];
const ALL_STATE_MANAGEMENT: StateManagement[] = [
  'none',
  'pinia',
  'vuex',
  'redux-toolkit',
  'zustand',
  'mobx',
];

function profile(
  framework: ProjectProfile['framework'],
  bundler: ProjectProfile['bundler'],
  router: Router,
  stateManagement: StateManagement,
): ProjectProfile {
  return {
    schemaVersion: 2,
    projectName: `${framework}-app`,
    framework,
    bundler,
    router,
    stateManagement,
    preset: 'standard',
    appType: 'web-app',
    packageManager: 'pnpm',
    nodeTarget: '>=18.0.0',
    testing: { unit: 'none', e2e: 'none' },
    quality: {
      eslint: true,
      stylelint: false,
      prettier: true,
      editorconfig: true,
      commitlint: false,
    },
    ai: { devTools: ['qoder'], skills: [], mcpServers: [] },
    featureDomains: [],
  };
}

test('ProjectProfile capability matrix accepts every legal combination and rejects cross-framework combinations', () => {
  for (const framework of ['react', 'vue', 'next'] as const) {
    const capabilities = PROJECT_CAPABILITIES[framework];

    for (const bundler of BUNDLERS) {
      for (const router of ALL_ROUTERS) {
        for (const stateManagement of ALL_STATE_MANAGEMENT) {
          const candidate = profile(framework, bundler, router, stateManagement);
          const valid =
            capabilities.bundlers.includes(bundler) &&
            capabilities.routers.includes(router) &&
            capabilities.stateManagement.includes(stateManagement);

          if (valid) {
            assert.doesNotThrow(() => validateProjectProfile(candidate));
          } else {
            assert.throws(() => validateProjectProfile(candidate));
          }
        }
      }
    }
  }
});

test('parseProjectProfile upgrades v1 metadata in memory', async () => {
  const fixtures = (await fs.readJson(
    path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'project-meta-v1.json'),
  )) as unknown[];

  const profiles = fixtures.map((fixture) => parseProjectProfile(fixture));

  assert.deepEqual(
    profiles.map(({ schemaVersion, projectName, preset }) => ({
      schemaVersion,
      projectName,
      preset,
    })),
    [
      { schemaVersion: 2, projectName: 'legacy-react', preset: 'standard' },
      { schemaVersion: 2, projectName: 'legacy-vue', preset: 'standard' },
      { schemaVersion: 2, projectName: 'legacy-next', preset: 'standard' },
    ],
  );
  assert.equal(profiles[2].router, 'next-app-router');
  assert.equal(profiles[2].stateManagement, 'none');
});

test('parseProjectProfile rejects unknown future schemas', () => {
  assert.throws(
    () => parseProjectProfile({ schemaVersion: 3, framework: 'react' }),
    /Unsupported ProjectProfile schemaVersion: 3/,
  );
});

test('framework rules follow selected router and state capabilities', async () => {
  const piniaRules = await loadRuleSources('vue', {
    router: 'none',
    stateManagement: 'pinia',
  });
  const vuexRules = await loadRuleSources('vue', {
    router: 'none',
    stateManagement: 'vuex',
  });
  const reactRules = await loadRuleSources('react', {
    router: 'none',
    stateManagement: 'zustand',
  });

  assert.equal(
    piniaRules.some((rule) => rule.category === 'pinia'),
    true,
  );
  assert.equal(
    vuexRules.some((rule) => rule.category === 'vuex'),
    true,
  );
  assert.equal(
    vuexRules.some((rule) => rule.category === 'pinia'),
    false,
  );
  assert.equal(
    reactRules.some((rule) => rule.category === 'zustand'),
    true,
  );
  assert.equal(
    reactRules.some((rule) => rule.category === 'react-router'),
    false,
  );
});

test('none router and state install no optional dependencies or rules', async () => {
  const projectPath = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-profile-none-'));

  try {
    await initializeProject({
      projectName: 'profile-none',
      projectPath,
      framework: 'react',
      router: 'none',
      stateManagement: 'none',
      bundler: 'vite',
      lintTools: ['eslint', 'prettier'],
      devTools: ['qoder'],
      skills: [],
      mcpServers: [],
      featureDomains: [],
    });

    const pkg = await fs.readJson(path.join(projectPath, 'package.json'));
    assert.equal(pkg.dependencies['react-router-dom'], undefined);
    assert.equal(pkg.dependencies['@reduxjs/toolkit'], undefined);
    assert.equal(pkg.dependencies.zustand, undefined);
    assert.equal(pkg.dependencies.mobx, undefined);

    const qoderRules = await fs.readdir(path.join(projectPath, '.qoder', 'rules'));
    assert.equal(qoderRules.some((name) => name.startsWith('react-router-')), false);
    assert.equal(qoderRules.some((name) => name.startsWith('zustand-')), false);
    assert.equal(qoderRules.some((name) => name.startsWith('redux-toolkit-')), false);
    assert.equal(qoderRules.some((name) => name.startsWith('mobx-')), false);

    const projectMeta = await fs.readJson(path.join(projectPath, '.fe-kit', 'project.json'));
    assert.equal(projectMeta.schemaVersion, 2);
    assert.equal(projectMeta.preset, 'standard');
  } finally {
    await fs.remove(projectPath);
  }
});

test('Next profile never emits React Router rules', async () => {
  const projectPath = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-profile-next-'));

  try {
    await initializeProject({
      projectName: 'profile-next',
      projectPath,
      framework: 'next',
      router: 'next-app-router',
      stateManagement: 'none',
      bundler: 'next',
      lintTools: ['eslint', 'prettier'],
      devTools: ['qoder'],
      skills: [],
      mcpServers: [],
      featureDomains: [],
    });

    const qoderRules = await fs.readdir(path.join(projectPath, '.qoder', 'rules'));
    assert.equal(qoderRules.some((name) => name.startsWith('react-router-')), false);
    assert.equal(qoderRules.some((name) => name.startsWith('zustand-')), false);
  } finally {
    await fs.remove(projectPath);
  }
});
