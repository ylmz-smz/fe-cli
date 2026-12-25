import path from 'node:path';
import fs from 'fs-extra';
import { projectFiles } from './project-files.js';
import { skillRecommendations } from '../skills/config.js';
import { detectProject } from './detect-project.js';
import { detectStack } from './detect-stack.js';
import type { StateManagement } from '../types/project-profile.js';
import { readJsonSafe } from '../utils/fs.js';

interface PackageInfo extends Record<string, unknown> {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  packageManager?: string;
}

export async function analyzeProject(root: string) {
  const pkg = await readJsonSafe<PackageInfo>(path.join(root, 'package.json'));
  if (!pkg) throw new Error('Run from a project directory containing package.json.');
  const [stack, classic] = await Promise.all([detectStack(root, pkg), detectProject(root, pkg)]);
  if (!stack) throw new Error('Invalid package.json.');
  if (classic && classic.framework === stack.framework) Object.assign(stack, classic);
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const installed = (names: string[]) => names.filter((name) => Object.hasOwn(deps, name));
  const files = projectFiles(root);
  const { directories } = files;
  if (stack.framework === 'next') {
    const app = directories.includes('app') || directories.includes('src/app');
    const pages = directories.includes('pages') || directories.includes('src/pages');
    stack.router =
      app && pages
        ? 'next-mixed'
        : pages
          ? 'next-pages-router'
          : app
            ? 'next-app-router'
            : undefined;
  }
  const declaration = deps[stack.framework];
  const version =
    typeof declaration === 'string'
      ? declaration.match(/^[~^=v ]*(\d+(?:\.\d+){0,2})(?:$|[-+ ])/u)?.[1]
      : undefined;
  const meta = await readJsonSafe<{ appType?: string; packageManager?: string }>(
    path.join(root, '.fe-kit/project.json'),
  );
  const appType = ['web-app', 'portal', 'admin'].find((type) => type === meta?.appType);
  const vue2 =
    (stack.framework === 'vue' &&
      (version?.split('.')[0] === '2' ||
        (!version && ('vue-template-compiler' in deps || /^2\./.test(declaration))))) ||
    (stack.framework === 'nuxt' && version?.split('.')[0] === '2');
  const lockManagers: Record<string, string> = {
    'pnpm-lock.yaml': 'pnpm',
    'yarn.lock': 'yarn',
    'package-lock.json': 'npm',
    'bun.lock': 'bun',
    'bun.lockb': 'bun',
  };
  const managers = Object.values(lockManagers);
  const lockfiles = Object.keys(lockManagers).filter((file) =>
    fs.lstatSync(path.join(root, file), { throwIfNoEntry: false })?.isFile(),
  );
  const detectedManagers = new Set(lockfiles.map((file) => lockManagers[file]));
  const packageManager =
    managers.find(
      (name) => typeof pkg.packageManager === 'string' && pkg.packageManager.startsWith(name + '@'),
    ) ??
    (detectedManagers.size === 1 ? [...detectedManagers][0] : undefined) ??
    managers.find((name) => name === meta?.packageManager);
  const facts = {
    ...stack,
    version,
    vue2,
    appType,
    packageManager,
    ...files,
    lockfiles,
    testing: installed([
      'vitest',
      'jest',
      '@testing-library/react',
      '@testing-library/vue',
      '@vue/test-utils',
      '@playwright/test',
      'cypress',
      'msw',
    ]),
    data: installed([
      '@tanstack/react-query',
      '@tanstack/vue-query',
      'swr',
      '@apollo/client',
      'graphql',
    ]),
    forms: installed(['react-hook-form', 'formik', 'vee-validate', 'zod', 'yup']),
    uiLibraries: installed([
      'element-plus',
      'element-ui',
      'antd',
      'ant-design-vue',
      '@arco-design/web-vue',
      '@mui/material',
      'naive-ui',
      'vant',
      '@ant-design/pro-components',
      '@arco-design/web-react',
      '@chakra-ui/react',
      'vuetify',
      'tdesign-vue-next',
      'tdesign-react',
    ]),
    styles: installed(['sass', 'less', 'tailwindcss', 'unocss', 'styled-components']),
    http: installed(['axios', 'ky', 'ofetch']),
    checks: [
      'format:check',
      'lint',
      'typecheck',
      'type-check',
      'test',
      'test:unit',
      'test:component',
      'test:e2e',
      'e2e',
      'build',
      'verify',
      'check',
    ].filter((key) => typeof pkg.scripts?.[key] === 'string' && pkg.scripts[key].trim()),
  };
  return { ...facts, recommendations: skillRecommendations(facts) };
}

export type Analysis = Awaited<ReturnType<typeof analyzeProject>>;

export function ruleContext(project: Analysis) {
  const { router, stateManagement, hasTypeScript, directories, vue2 } = project;
  return {
    framework: project.framework,
    hasTypeScript,
    directories,
    routeFiles: project.routeFiles,
    vue2,
    router: router === 'vue-router' || router === 'react-router' ? router : undefined,
    stateManagement: stateManagement as StateManagement | undefined,
  } as const;
}

export async function ensureAgents(root: string) {
  const file = path.join(root, 'AGENTS.md');
  if (await fs.pathExists(file)) return;
  const lines = [
    '# Project guide',
    '',
    'Follow nearby implementations. Reuse existing components and request helpers.',
    'Preserve routes, APIs and user workflows. Report checks run and remaining gaps.',
    '',
    'Consult `.fe-kit/context.md` for entry points, nearby examples and validation scripts.',
    'Check the current source and package.json if the map is stale.',
    '',
  ];
  await fs.writeFile(file, lines.join('\n'), { flag: 'wx' });
}
