import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { detectStack } from '../src/core/detect-stack.js';

const CASES = [
  {
    label: 'Vue + Vite + TS',
    pkg: {
      name: 'test-vue',
      dependencies: { vue: '^3.5.0', 'vue-router': '^4.5.0' },
      devDependencies: { vite: '^6.3.0', typescript: '^5.8.0' },
    },
    tsconfig: true,
    expect: { projectKind: 'frontend', framework: 'vue', bundler: 'vite', hasTypeScript: true },
  },
  {
    label: 'React + Webpack',
    pkg: {
      name: 'test-react',
      dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
      devDependencies: { webpack: '^5.99.0' },
    },
    expect: { projectKind: 'frontend', framework: 'react', bundler: 'webpack', hasTypeScript: false },
  },
  {
    label: 'Next.js',
    pkg: {
      name: 'test-next',
      dependencies: { next: '^15.0.0', react: '^19.0.0' },
      devDependencies: { typescript: '^5.8.0' },
    },
    tsconfig: true,
    expect: { projectKind: 'frontend', framework: 'next', hasTypeScript: true },
  },
  {
    label: 'Nuxt',
    pkg: {
      name: 'test-nuxt',
      dependencies: { nuxt: '^3.15.0', vue: '^3.5.0' },
    },
    expect: { projectKind: 'frontend', framework: 'nuxt', hasTypeScript: false },
  },
  {
    label: 'Node CLI',
    pkg: {
      name: 'test-node-cli',
      type: 'module',
      bin: { mycli: 'dist/cli.mjs' },
      devDependencies: { '@types/node': '^22.0.0', typescript: '^5.8.0' },
    },
    tsconfig: true,
    expect: { projectKind: 'node', framework: 'unknown', hasTypeScript: true },
  },
  {
    label: 'Node server',
    pkg: { name: 'test-express', dependencies: { express: '^4.21.0' } },
    expect: { projectKind: 'node', framework: 'unknown', hasTypeScript: false },
  },
  {
    label: 'Bare JavaScript',
    pkg: { name: 'test-bare' },
    expect: { projectKind: 'unknown', framework: 'unknown', hasTypeScript: false },
  },
] as const;

for (const fixture of CASES) {
  test(`detectStack detects ${fixture.label}`, async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-detect-stack-'));

    try {
      await fs.writeJson(path.join(root, 'package.json'), fixture.pkg);
      if ('tsconfig' in fixture && fixture.tsconfig) {
        await fs.writeJson(path.join(root, 'tsconfig.json'), {});
      }

      const detected = await detectStack(root);
      assert.ok(detected);
      for (const [key, expected] of Object.entries(fixture.expect)) {
        assert.equal(detected[key as keyof typeof detected], expected);
      }
    } finally {
      await fs.remove(root);
    }
  });
}
