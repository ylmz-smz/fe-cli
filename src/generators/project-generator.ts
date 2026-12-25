import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';
import type { InitAnswers } from '../types/selections.js';
import { SCAFFOLD_VERSIONS } from '../constants/dependency-versions.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function resolveTemplatePath(...segments: string[]): Promise<string | null> {
  const candidates = [
    path.resolve(__dirname, '..', 'templates', ...segments),
    path.resolve(__dirname, 'templates', ...segments),
  ];

  for (const candidate of candidates) {
    if (await fs.pathExists(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function resolveTemplateDir(framework: string, bundler: string): Promise<string | null> {
  return resolveTemplatePath(`${framework}-${bundler}-ts`);
}

async function copyStarterStyle(
  projectPath: string,
  framework: InitAnswers['framework'],
): Promise<void> {
  const source = await resolveTemplatePath('starter.css');
  if (!source) throw new Error('Starter stylesheet is missing from the template assets.');

  const target =
    framework === 'next'
      ? path.join(projectPath, 'app', 'starter.css')
      : path.join(projectPath, 'src', 'starter.css');
  await fs.copy(source, target, { overwrite: false });
}

export async function generateProject(answers: InitAnswers): Promise<void> {
  const { projectPath, framework, bundler } = answers;

  await fs.ensureDir(projectPath);

  const srcTemplate = await resolveTemplateDir(framework, bundler);
  if (srcTemplate) {
    const entry = framework === 'next' ? 'app/page.tsx' : framework === 'vue' ? 'src/App.vue' : 'src/App.tsx';
    const target = path.join(projectPath, entry);
    const plainEntry = !answers.devTools.length && !(await fs.pathExists(target));
    await fs.copy(srcTemplate, projectPath, { overwrite: false });
    if (plainEntry) {
      const page = await fs.readFile(target, 'utf8');
      await fs.writeFile(target, page.replace('完整工程契约见 <code>AGENTS.md</code>', '工程说明见 <code>README.md</code>'));
    }
    logger.success(`Template ${framework}-${bundler}-ts copied`);
  } else {
    logger.warn(`No full template for ${framework}-${bundler}-ts. Generating minimal project.`);
    await generateMinimalProject(answers);
  }

  await copyStarterStyle(projectPath, framework);
  await patchPackageJson(answers);
  await generateVerificationFiles(answers);
  logger.success('package.json configured');

  await ensureNextStyleScaffold(projectPath, framework);
}

async function ensureNextStyleScaffold(
  projectPath: string,
  framework: InitAnswers['framework'],
): Promise<void> {
  const dirs = [path.join(projectPath, 'public')];

  await Promise.all(dirs.map((d) => fs.ensureDir(d)));

  const keepFiles = [path.join(projectPath, 'public', '.gitkeep')];
  await Promise.all(keepFiles.map((p) => fs.ensureFile(p)));

  if (framework === 'vue') {
    await fs.ensureDir(path.join(projectPath, 'src', 'composables'));
    await fs.ensureFile(path.join(projectPath, 'src', 'composables', 'README.md'));
    await fs.writeFile(
      path.join(projectPath, 'src', 'composables', 'README.md'),
      ['# composables/', '', 'Vue 项目里这里更常放 composables。', ''].join('\n'),
      'utf-8',
    );
  }
}

async function generateMinimalProject(answers: InitAnswers): Promise<void> {
  const { projectPath, framework, bundler } = answers;

  if (framework === 'next') {
    await generateMinimalNextProject(projectPath);
    return;
  }

  const srcDir = path.join(projectPath, 'src');
  await fs.ensureDir(srcDir);

  const mainFile = framework === 'react' ? 'main.tsx' : 'main.ts';

  const mainContent =
    framework === 'react'
      ? [
          "import React from 'react';",
          "import ReactDOM from 'react-dom/client';",
          "import App from './App';",
          '',
          "ReactDOM.createRoot(document.getElementById('root')!).render(",
          '  <React.StrictMode>',
          '    <App />',
          '  </React.StrictMode>,',
          ');',
        ].join('\n')
      : [
          "import { createApp } from 'vue';",
          "import App from './App.vue';",
          '',
          "createApp(App).mount('#app');",
        ].join('\n');

  await fs.writeFile(path.join(srcDir, mainFile), mainContent, 'utf-8');

  if (framework === 'react') {
    await fs.writeFile(
      path.join(srcDir, 'App.tsx'),
      [
        "import React from 'react';",
        '',
        'function App() {',
        '  return (',
        '    <main>',
        '      <h1>fe-kit 项目开发指南</h1>',
        '    </main>',
        '  );',
        '}',
        '',
        'export default App;',
      ].join('\n'),
      'utf-8',
    );
  } else {
    await fs.writeFile(
      path.join(srcDir, 'App.vue'),
      [
        '<script setup lang="ts">',
        "const title = 'fe-kit 项目开发指南';",
        '</script>',
        '',
        '<template>',
        '  <main>',
        '    <h1>{{ title }}</h1>',
        '  </main>',
        '</template>',
      ].join('\n'),
      'utf-8',
    );

    await fs.writeFile(
      path.join(srcDir, 'env.d.ts'),
      [
        "declare module '*.vue' {",
        "  import type { DefineComponent } from 'vue';",
        '  const component: DefineComponent;',
        '  export default component;',
        '}',
        '',
      ].join('\n'),
      'utf-8',
    );
  }

  await fs.writeFile(
    path.join(projectPath, 'index.html'),
    [
      '<!doctype html>',
      '<html lang="en">',
      '  <head>',
      '    <meta charset="UTF-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      '    <title>fe-kit project</title>',
      '  </head>',
      '  <body>',
      `    <div id="${framework === 'react' ? 'root' : 'app'}"></div>`,
      `    <script type="module" src="/src/${mainFile}"></script>`,
      '  </body>',
      '</html>',
    ].join('\n'),
    'utf-8',
  );

  const tsconfig = {
    compilerOptions: {
      target: 'ES2020',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      jsx: framework === 'react' ? 'react-jsx' : 'preserve',
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      resolveJsonModule: true,
      isolatedModules: true,
      baseUrl: '.',
      paths: { '@/*': ['src/*'] },
    },
    include: ['src'],
  };
  await fs.writeJson(path.join(projectPath, 'tsconfig.json'), tsconfig, { spaces: 2 });

  await writeBundlerConfig(projectPath, framework, bundler);
}

async function generateMinimalNextProject(projectPath: string): Promise<void> {
  const appDir = path.join(projectPath, 'app');
  await fs.ensureDir(appDir);

  await fs.writeFile(
    path.join(appDir, 'layout.tsx'),
    [
      "import type { ReactNode } from 'react';",
      '',
      'export default function RootLayout({ children }: { children: ReactNode }) {',
      '  return (',
      '    <html lang="en">',
      '      <body>{children}</body>',
      '    </html>',
      '  );',
      '}',
      '',
    ].join('\n'),
    'utf-8',
  );

  await fs.writeFile(
    path.join(appDir, 'page.tsx'),
    [
      'export default function HomePage() {',
      '  return (',
      '    <main>',
      '      <h1>fe-kit 项目开发指南</h1>',
      '    </main>',
      '  );',
      '}',
      '',
    ].join('\n'),
    'utf-8',
  );

  await fs.writeFile(
    path.join(projectPath, 'next-env.d.ts'),
    [
      '/// <reference types="next" />',
      '/// <reference types="next/image-types/global" />',
      '',
      '// NOTE: This file should not be edited',
      '',
    ].join('\n'),
    'utf-8',
  );

  await fs.writeJson(
    path.join(projectPath, 'tsconfig.json'),
    {
      compilerOptions: {
        target: 'ES2020',
        lib: ['dom', 'dom.iterable', 'esnext'],
        allowJs: true,
        skipLibCheck: true,
        strict: true,
        noEmit: true,
        esModuleInterop: true,
        module: 'esnext',
        moduleResolution: 'bundler',
        resolveJsonModule: true,
        isolatedModules: true,
        jsx: 'preserve',
        incremental: true,
        plugins: [{ name: 'next' }],
        baseUrl: '.',
        paths: { '@/*': ['*'] },
      },
      include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
      exclude: ['node_modules'],
    },
    { spaces: 2 },
  );
}

async function writeBundlerConfig(
  projectPath: string,
  framework: string,
  bundler: string,
): Promise<void> {
  if (bundler === 'vite') {
    const plugin =
      framework === 'react'
        ? "import react from '@vitejs/plugin-react';"
        : "import vue from '@vitejs/plugin-vue';";
    const pluginCall = framework === 'react' ? 'react()' : 'vue()';

    await fs.writeFile(
      path.join(projectPath, 'vite.config.ts'),
      [
        "import { defineConfig } from 'vite';",
        plugin,
        '',
        'export default defineConfig({',
        `  plugins: [${pluginCall}],`,
        '  resolve: {',
        "    alias: { '@': '/src' },",
        '  },',
        '});',
      ].join('\n'),
      'utf-8',
    );
  } else if (bundler === 'webpack') {
    await fs.writeFile(
      path.join(projectPath, 'webpack.config.cjs'),
      [
        '// Webpack config placeholder — full template coming in P1',
        "const path = require('path');",
        '',
        'module.exports = {',
        "  mode: 'development',",
        "  entry: './src/main." + (framework === 'react' ? 'tsx' : 'ts') + "',",
        '  resolve: {',
        "    extensions: ['.ts', '.tsx', '.js', '.jsx', '.vue'],",
        '  },',
        '};',
      ].join('\n'),
      'utf-8',
    );
  } else if (bundler === 'rspack') {
    await fs.writeFile(
      path.join(projectPath, 'rspack.config.cjs'),
      [
        '// Rspack config placeholder — full template coming in P1',
        "const { defineConfig } = require('@rspack/cli');",
        '',
        'module.exports = defineConfig({',
        "  entry: { main: './src/main." + (framework === 'react' ? 'tsx' : 'ts') + "' },",
        '  module: {',
        '    rules: [',
        "      { test: /\\.tsx?$/, exclude: /node_modules/, loader: 'builtin:swc-loader' },",
        '    ],',
        '  },',
        '});',
      ].join('\n'),
      'utf-8',
    );
  }
}

async function patchPackageJson(answers: InitAnswers): Promise<void> {
  const {
    projectPath,
    projectName: name,
    framework,
    bundler,
    router,
    stateManagement,
    lintTools,
  } = answers;
  const pkgPath = path.join(projectPath, 'package.json');
  const existing = (await fs.pathExists(pkgPath)) ? await fs.readJson(pkgPath) : {};

  const deps: Record<string, string> = { ...existing.dependencies };
  const devDeps: Record<string, string> = { ...existing.devDependencies };
  const versions = SCAFFOLD_VERSIONS;

  if (framework === 'vue') {
    deps.vue = versions.framework.vue;
    if (router === 'vue-router') deps['vue-router'] = versions.framework.vueRouter;
    if (stateManagement === 'pinia') deps.pinia = versions.framework.pinia;
    if (stateManagement === 'vuex') deps.vuex = versions.framework.vuex;

    devDeps['vue-tsc'] = versions.language.vueTsc;
    devDeps['@vue/tsconfig'] = versions.language.vueTsconfig;
    devDeps['@types/node'] = versions.language.nodeTypes;
  } else if (framework === 'react') {
    deps.react = versions.framework.react;
    deps['react-dom'] = versions.framework.reactDom;
    devDeps['@types/react'] = versions.framework.reactTypes;
    devDeps['@types/react-dom'] = versions.framework.reactDomTypes;
    if (router === 'react-router') deps['react-router-dom'] = versions.framework.reactRouterDom;
    if (stateManagement === 'redux-toolkit') {
      deps['@reduxjs/toolkit'] = versions.framework.reduxToolkit;
      deps['react-redux'] = versions.framework.reactRedux;
    }
    if (stateManagement === 'zustand') deps.zustand = versions.framework.zustand;
    if (stateManagement === 'mobx') {
      deps.mobx = versions.framework.mobx;
      deps['mobx-react-lite'] = versions.framework.mobxReactLite;
    }
  } else {
    deps.next = versions.framework.next;
    deps.react = versions.framework.react;
    deps['react-dom'] = versions.framework.reactDom;
    devDeps['@types/react'] = versions.framework.reactTypes;
    devDeps['@types/react-dom'] = versions.framework.reactDomTypes;
    devDeps['@types/node'] = versions.language.nodeTypes;

    if (stateManagement === 'redux-toolkit') {
      deps['@reduxjs/toolkit'] = versions.framework.reduxToolkit;
      deps['react-redux'] = versions.framework.reactRedux;
    }
    if (stateManagement === 'zustand') deps.zustand = versions.framework.zustand;
  }

  devDeps.typescript = versions.language.typescript;

  if (answers.testing?.unit === 'vitest') {
    devDeps.vitest = versions.testing.vitest;

    if (framework === 'vue') {
      devDeps.jsdom = versions.testing.jsdom;
      devDeps['@testing-library/vue'] = versions.testing.testingLibraryVue;
      devDeps['@vue/compiler-sfc'] = versions.testing.vueCompilerSfc;
      devDeps['@vitejs/plugin-vue'] = versions.bundler.vitePluginVue;
    } else if (framework === 'react') {
      devDeps.jsdom = versions.testing.jsdom;
      devDeps['@testing-library/dom'] = versions.testing.testingLibraryDom;
      devDeps['@testing-library/react'] = versions.testing.testingLibraryReact;
    } else {
      devDeps['@vitejs/plugin-react'] = versions.bundler.vitePluginReact;
    }
  }

  if (answers.testing?.e2e === 'playwright') {
    devDeps['@playwright/test'] = versions.testing.playwright;
    devDeps['@types/node'] = versions.language.nodeTypes;
  }

  if (bundler === 'vite') {
    devDeps.vite = versions.bundler.vite;
    if (framework === 'react') devDeps['@vitejs/plugin-react'] = versions.bundler.vitePluginReact;
    if (framework === 'vue') devDeps['@vitejs/plugin-vue'] = versions.bundler.vitePluginVue;
  } else if (bundler === 'webpack') {
    devDeps.webpack = versions.bundler.webpack;
    devDeps['webpack-cli'] = versions.bundler.webpackCli;
    devDeps['webpack-dev-server'] = versions.bundler.webpackDevServer;
    devDeps['ts-loader'] = versions.bundler.tsLoader;
    devDeps['css-loader'] = versions.bundler.cssLoader;
    devDeps['style-loader'] = versions.bundler.styleLoader;
    devDeps['html-webpack-plugin'] = versions.bundler.htmlWebpackPlugin;

    if (framework === 'vue') {
      devDeps['vue-loader'] = versions.bundler.vueLoader;
    }
  } else if (bundler === 'rspack') {
    devDeps['@rspack/core'] = versions.bundler.rspackCore;
    devDeps['@rspack/cli'] = versions.bundler.rspackCli;

    if (framework === 'vue') {
      devDeps['vue-loader'] = versions.bundler.rspackVueLoader;
    }
  }

  const scripts: Record<string, string> = { ...existing.scripts };
  if (bundler === 'vite') {
    scripts.dev = 'vite';
    scripts.build = framework === 'vue' ? 'vue-tsc -b && vite build' : 'vite build';
    scripts.preview = 'vite preview';
  } else if (bundler === 'webpack') {
    scripts.dev = 'webpack serve --config webpack.config.cjs --mode development';
    scripts.build = 'webpack --config webpack.config.cjs --mode production';
  } else if (bundler === 'rspack') {
    scripts.dev = 'rspack serve --config rspack.config.cjs';
    scripts.build = 'rspack build --config rspack.config.cjs';
  } else if (bundler === 'next') {
    scripts.dev = 'next dev';
    scripts.build = 'next build';
    scripts.start = 'next start';
  }

  scripts.typecheck = framework === 'vue' ? 'vue-tsc --noEmit' : 'tsc --noEmit';
  scripts.test = answers.testing?.unit === 'vitest' ? 'vitest run' : 'node --test';

  if (lintTools.includes('eslint')) {
    scripts.lint = 'eslint .';
  } else {
    scripts.lint = scripts.typecheck;
  }
  if (lintTools.includes('prettier')) {
    scripts.format = 'prettier --write .';
    scripts['format:check'] = 'prettier --check .';
  } else {
    scripts.format = 'node -e "console.log(\'Prettier is not configured\')"';
    scripts['format:check'] = scripts.format;
  }

  const packageManager = answers.packageManager ?? 'pnpm';
  const run = `${packageManager} run`;
  scripts.verify = ['format:check', 'lint', 'typecheck', 'test', 'build']
    .map((script) => `${run} ${script}`)
    .join(' && ');

  if (answers.testing?.e2e === 'playwright') {
    scripts['test:e2e'] = 'playwright test';
  }

  const pkg: Record<string, unknown> = {
    ...existing,
    name,
    version: '0.1.0',
    private: true,
    engines: {
      node: answers.nodeTarget ?? '>=20.19.0',
    },
    scripts,
    dependencies: deps,
    devDependencies: devDeps,
  };

  if (framework !== 'next') {
    pkg.type = 'module';
  } else {
    delete pkg.type;
  }

  await fs.writeJson(pkgPath, pkg, { spaces: 2 });
}

async function generateVerificationFiles(answers: InitAnswers): Promise<void> {
  if (answers.testing?.unit === 'vitest') {
    await writeVitestFiles(answers);
  }
  if (answers.testing?.e2e === 'playwright') {
    await writePlaywrightFiles(answers);
  }
  await includeVerificationFilesInTypecheck(answers);
  if (answers.preset !== 'minimal') {
    await writeCiWorkflow(answers.projectPath);
  }
}

async function includeVerificationFilesInTypecheck(answers: InitAnswers): Promise<void> {
  const tsconfigPath = path.join(answers.projectPath, 'tsconfig.json');
  if (!(await fs.pathExists(tsconfigPath))) return;

  const tsconfig = (await fs.readJson(tsconfigPath)) as { include?: string[] };
  const verificationPatterns = [
    ...(answers.testing?.unit === 'vitest'
      ? ['tests/**/*', answers.framework === 'next' ? 'vitest.config.mts' : 'vitest.config.ts']
      : []),
    ...(answers.testing?.e2e === 'playwright' ? ['e2e/**/*', 'playwright.config.ts'] : []),
  ];
  tsconfig.include = [...new Set([...(tsconfig.include ?? []), ...verificationPatterns])];
  await fs.writeJson(tsconfigPath, tsconfig, { spaces: 2 });
}

async function writeVitestFiles(answers: InitAnswers): Promise<void> {
  const testsDir = path.join(answers.projectPath, 'tests');
  await fs.ensureDir(testsDir);

  const browser = answers.testing?.e2e === 'playwright';
  const vue = answers.framework === 'vue';
  const next = answers.framework === 'next';
  const config = [
    ...(vue ? ["import vue from '@vitejs/plugin-vue';"] : []),
    ...(next ? ["import react from '@vitejs/plugin-react';"] : []),
    browser
      ? "import { configDefaults, defineConfig } from 'vitest/config';"
      : "import { defineConfig } from 'vitest/config';",
    '',
    'export default defineConfig({',
    ...(vue ? ['  plugins: [vue()],'] : []),
    ...(next ? ['  plugins: [react()],'] : []),
    `  test: { environment: '${next ? 'node' : 'jsdom'}'${browser ? ", exclude: [...configDefaults.exclude, 'e2e/**']" : ''} },`,
    '});',
    '',
  ];

  const appImport =
    answers.framework === 'vue'
      ? "import App from '../src/App.vue';"
      : "import App from '../src/App';";
  const library = answers.framework === 'vue' ? '@testing-library/vue' : '@testing-library/react';
  const renderApp = answers.framework === 'vue' ? '    render(App);' : '    render(<App />);';
  const extension = answers.framework === 'vue' || answers.framework === 'next' ? 'ts' : 'tsx';
  const testContent =
    answers.framework === 'next'
      ? [
          "import { renderToStaticMarkup } from 'react-dom/server';",
          "import { describe, expect, it } from 'vitest';",
          "import HomePage from '../app/page';",
          '',
          "describe('home page', () => {",
          "  it('renders the project heading', () => {",
          '    const html = renderToStaticMarkup(HomePage());',
          "    const title = html.match(/<h1\\b[^>]*>(.*?)<\\/h1>/s)?.[1];",
          "    expect(title?.replace(/<[^>]+>/g, '').trim()).toBe('fe-kit 项目开发指南');",
          '  });',
          '});',
          '',
        ]
      : [
          `import { cleanup, render, screen } from '${library}';`,
          "import { afterEach, describe, expect, it } from 'vitest';",
          appImport,
          '',
          'afterEach(cleanup);',
          '',
          "describe('application shell', () => {",
          "  it('renders the accessible project heading', () => {",
          renderApp,
          "    expect(screen.getByRole('heading', { name: /fe-kit/i })).toBeTruthy();",
          '  });',
          '});',
          '',
        ];

  await Promise.all([
    fs.writeFile(
      path.join(
        answers.projectPath,
        answers.framework === 'next' ? 'vitest.config.mts' : 'vitest.config.ts',
      ),
      config.join('\n'),
      'utf-8',
    ),
    fs.writeFile(path.join(testsDir, `app.test.${extension}`), testContent.join('\n'), 'utf-8'),
  ]);
}

async function writePlaywrightFiles(answers: InitAnswers): Promise<void> {
  const e2eDir = path.join(answers.projectPath, 'e2e');
  await fs.ensureDir(e2eDir);

  const port = answers.bundler === 'vite' ? 5173 : answers.bundler === 'next' ? 3000 : 8080;
  const manager = answers.packageManager ?? 'pnpm';
  const devArgs =
    answers.bundler === 'vite'
      ? (manager === 'npm' ? ' --' : '') + ' --host 127.0.0.1 --strictPort'
      : '';
  const config = [
    "import { defineConfig, devices } from '@playwright/test';",
    '',
    'export default defineConfig({',
    "  testDir: './e2e',",
    "  use: { baseURL: 'http://127.0.0.1:" + port + "' },",
    "  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],",
    '  webServer: {',
    `    command: '${manager} run dev${devArgs}',`,
    `    url: 'http://127.0.0.1:${port}',`,
    '    reuseExistingServer: !process.env.CI,',
    '  },',
    '});',
    '',
  ];
  const spec = [
    "import { expect, test } from '@playwright/test';",
    '',
    "test('renders the application shell', async ({ page }) => {",
    "  await page.goto('/');",
    "  await expect(page.getByRole('heading', { name: /fe-kit/i })).toBeVisible();",
    '});',
    '',
  ];

  await Promise.all([
    fs.writeFile(
      path.join(answers.projectPath, 'playwright.config.ts'),
      config.join('\n'),
      'utf-8',
    ),
    fs.writeFile(path.join(e2eDir, 'app.spec.ts'), spec.join('\n'), 'utf-8'),
  ]);
}

async function writeCiWorkflow(projectPath: string): Promise<void> {
  const workflow = [
    'name: CI',
    '',
    'on:',
    '  push:',
    '  pull_request:',
    '',
    'jobs:',
    '  verify:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: pnpm/action-setup@v4',
    '        with:',
    '          version: 9.15.9',
    '      - uses: actions/setup-node@v4',
    '        with:',
    '          node-version: 22',
    '          cache: pnpm',
    '      - run: pnpm install --frozen-lockfile',
    '      - run: pnpm verify',
    '',
  ];

  const target = path.join(projectPath, '.github', 'workflows', 'ci.yml');
  await fs.ensureDir(path.dirname(target));
  await fs.writeFile(target, workflow.join('\n'), 'utf-8');
}
