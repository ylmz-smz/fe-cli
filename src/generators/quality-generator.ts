import path from 'node:path';
import fs from 'fs-extra';
import type { StackDetection, StackFramework } from '../core/detect-stack.js';
import type { QualityTool } from '../constants/lint.js';
import { logger } from '../utils/logger.js';
import { SCAFFOLD_VERSIONS } from '../constants/dependency-versions.js';

type Generator = (
  root: string,
  stack: StackDetection,
  packageManager?: string,
) => Promise<void>;

const GENERATORS: Record<QualityTool, Generator> = {
  eslint: generateEslint,
  stylelint: generateStylelint,
  prettier: generatePrettier,
  editorconfig: generateEditorConfig,
  commitlint: generateCommitlint,
};

export async function generateQualityTooling(
  root: string,
  stack: StackDetection,
  tools: QualityTool[],
  packageManager = 'pnpm',
): Promise<void> {
  const files = await fs.readdir(root);
  const existing: Record<QualityTool, RegExp> = {
    eslint: /^(eslint\.config\.|\.eslintrc)/,
    prettier: /^(prettier\.config\.|\.prettierrc|\.prettierignore$)/,
    editorconfig: /^\.editorconfig$/,
    stylelint: /^(stylelint\.config\.|\.stylelintrc)/,
    commitlint: /^(commitlint\.config\.|\.commitlintrc)/,
  };
  const pkg = await readPkg(root);
  for (const tool of tools) {
    const hasConfig = files.some(file => existing[tool].test(file)) ||
      Object.hasOwn(pkg, tool === 'eslint' ? 'eslintConfig' : tool) ||
      (tool === 'commitlint' && await fs.pathExists(path.join(root, '.husky', 'commit-msg')));
    if (hasConfig) {
      logger.info('Preserved existing ' + tool + ' configuration');
      continue;
    }
    await GENERATORS[tool](root, stack, packageManager);
  }
}

// ---------------------------------------------------------------------------
// ESLint — stack-aware config & optional bundler plugin
// ---------------------------------------------------------------------------

async function generateEslint(root: string, stack: StackDetection): Promise<void> {
  const pkg = await readPkg(root);
  const devDeps: Record<string, string> = {
    ...(pkg.devDependencies as Record<string, string> | undefined),
  };

  devDeps.eslint = '^9.25.0';
  devDeps['@eslint/js'] = '^9.25.0';
  devDeps.globals = '^16.0.0';

  if (stack.hasTypeScript) {
    devDeps['typescript-eslint'] = '^8.30.0';
  }

  addFrameworkEslintDeps(devDeps, stack.framework);

  pkg.devDependencies = devDeps;
  await writePkg(root, pkg);

  const configContent = buildEslintConfig(stack);
  await fs.writeFile(path.join(root, 'eslint.config.mjs'), `${configContent}\n`, 'utf-8');
  logger.success('ESLint 9 flat config generated');
}

function addFrameworkEslintDeps(devDeps: Record<string, string>, fw: StackFramework): void {
  if (fw === 'vue' || fw === 'nuxt') {
    devDeps['eslint-plugin-vue'] = '^10.0.0';
  } else if (fw === 'react') {
    devDeps['eslint-plugin-react-hooks'] = '^5.2.0';
    devDeps['eslint-plugin-react-refresh'] = '^0.4.0';
  } else if (fw === 'next') {
    devDeps['eslint-plugin-react-hooks'] = '^5.2.0';
    devDeps['@next/eslint-plugin-next'] = SCAFFOLD_VERSIONS.framework.next;
  }
}

function buildEslintConfig(stack: StackDetection): string {
  const fw = stack.framework;

  if (fw === 'vue' || fw === 'nuxt') return buildVueEslintConfig(stack);
  if (fw === 'next') return buildNextEslintConfig(stack);
  if (fw === 'react') return buildReactEslintConfig(stack);
  return buildGenericEslintConfig(stack);
}

function eslintConfigStart(stack: StackDetection): string[] {
  return stack.hasTypeScript
    ? [
        'export default tseslint.config(',
        "  { ignores: ['node_modules/**', 'dist/**', '.next/**', 'coverage/**'] },",
        "  { ignores: ['.{github,cursor,qoder,claude,codebuddy}/skills/**'] },",
        '  js.configs.recommended,',
        '  ...tseslint.configs.recommended,',
        '  {',
        "    files: ['*.config.cjs'],",
        "    languageOptions: { sourceType: 'commonjs', globals: globals.node },",
        "    rules: { '@typescript-eslint/no-require-imports': 'off' },",
        '  },',
      ]
    : [
        'export default [',
        "  { ignores: ['node_modules/**', 'dist/**', '.next/**', 'coverage/**'] },",
        "  { ignores: ['.{github,cursor,qoder,claude,codebuddy}/skills/**'] },",
        '  js.configs.recommended,',
        "  { files: ['*.config.cjs'], languageOptions: { sourceType: 'commonjs', globals: globals.node } },",
      ];
}

function buildVueEslintConfig(stack: StackDetection): string {
  const lines = [
    "import js from '@eslint/js';",
    ...(stack.hasTypeScript ? ["import tseslint from 'typescript-eslint';"] : []),
    "import pluginVue from 'eslint-plugin-vue';",
    "import globals from 'globals';",
    '',
    ...eslintConfigStart(stack),
    "  ...pluginVue.configs['flat/recommended'],",
    ...(stack.hasTypeScript
      ? [
          '  {',
          "    files: ['**/*.vue'],",
          '    languageOptions: {',
          '      parserOptions: { parser: tseslint.parser },',
          '    },',
          '    rules: {',
          "      'vue/multi-word-component-names': 'off',",
          '    },',
          '  },',
          ');',
        ]
      : ['];']),
  ];
  return lines.join('\n');
}

function buildReactEslintConfig(stack: StackDetection): string {
  const lines = [
    "import js from '@eslint/js';",
    ...(stack.hasTypeScript ? ["import tseslint from 'typescript-eslint';"] : []),
    "import reactHooks from 'eslint-plugin-react-hooks';",
    "import reactRefresh from 'eslint-plugin-react-refresh';",
    "import globals from 'globals';",
    '',
    ...eslintConfigStart(stack),
    '  {',
    "    files: ['**/*.{ts,tsx,js,jsx}'],",
    '    plugins: {',
    "      'react-hooks': reactHooks,",
    "      'react-refresh': reactRefresh,",
    '    },',
    '    languageOptions: {',
    '      globals: globals.browser,',
    '    },',
    '    rules: {',
    '      ...reactHooks.configs.recommended.rules,',
    "      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],",
    '    },',
    '  },',
    ...(stack.hasTypeScript ? [');'] : ['];']),
  ];
  return lines.join('\n');
}

function buildNextEslintConfig(stack: StackDetection): string {
  const lines = [
    "import js from '@eslint/js';",
    ...(stack.hasTypeScript ? ["import tseslint from 'typescript-eslint';"] : []),
    "import reactHooks from 'eslint-plugin-react-hooks';",
    "import nextPlugin from '@next/eslint-plugin-next';",
    "import globals from 'globals';",
    '',
    ...eslintConfigStart(stack),
    '  {',
    "    files: ['**/*.{ts,tsx,js,jsx}'],",
    '    plugins: {',
    "      'react-hooks': reactHooks,",
    "      '@next/next': nextPlugin,",
    '    },',
    '    languageOptions: {',
    '      globals: globals.browser,',
    '    },',
    '    rules: {',
    '      ...reactHooks.configs.recommended.rules,',
    '      ...nextPlugin.configs.recommended.rules,',
    "      ...nextPlugin.configs['core-web-vitals'].rules,",
    '    },',
    '  },',
    ...(stack.hasTypeScript ? [');'] : ['];']),
  ];
  return lines.join('\n');
}

function buildGenericEslintConfig(stack: StackDetection): string {
  const lines = [
    "import js from '@eslint/js';",
    ...(stack.hasTypeScript ? ["import tseslint from 'typescript-eslint';"] : []),
    "import globals from 'globals';",
    '',
    ...eslintConfigStart(stack),
    '  {',
    "    files: ['**/*.{ts,js}'],",
    '    languageOptions: {',
    '      globals: {',
    '        ...globals.node,',
    '      },',
    '    },',
    '  },',
    ...(stack.hasTypeScript ? [');'] : ['];']),
  ];
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Stylelint
// ---------------------------------------------------------------------------

async function generateStylelint(root: string, stack: StackDetection): Promise<void> {
  const pkg = await readPkg(root);
  const devDeps: Record<string, string> = {
    ...(pkg.devDependencies as Record<string, string> | undefined),
    stylelint: '^16.17.0',
    'stylelint-config-standard': '^37.0.0',
  };

  const fw = stack.framework;
  if (fw === 'vue' || fw === 'nuxt') {
    devDeps['stylelint-config-standard-vue'] = '^1.0.0';
  }

  pkg.devDependencies = devDeps;
  await writePkg(root, pkg);

  const extendsArr = ['stylelint-config-standard'];
  if (fw === 'vue' || fw === 'nuxt') {
    extendsArr.push('stylelint-config-standard-vue');
  }

  await fs.writeJson(
    path.join(root, '.stylelintrc.json'),
    { extends: extendsArr },
    { spaces: 2 },
  );
  logger.success('Stylelint config generated');
}

// ---------------------------------------------------------------------------
// Prettier
// ---------------------------------------------------------------------------

async function generatePrettier(root: string): Promise<void> {
  const pkg = await readPkg(root);
  pkg.devDependencies = {
    ...(pkg.devDependencies as Record<string, string> | undefined),
    prettier: '^3.5.0',
  };
  await writePkg(root, pkg);

  const config = {
    semi: true,
    singleQuote: true,
    tabWidth: 2,
    trailingComma: 'all' as const,
    printWidth: 100,
  };
  await fs.writeJson(path.join(root, '.prettierrc.json'), config, { spaces: 2 });
  await fs.writeFile(
    path.join(root, '.prettierignore'),
    [
      'node_modules',
      'dist',
      '.next',
      'coverage',
      '.fe-kit',
      '.qoder',
      '.cursor',
      '.claude',
      '.mcp.json',
      '.github/instructions',
      '.github/skills',
      '.codebuddy',
      '.trae',
      '.idea/fe-kit',
      'docs/bootstrap',
      'pnpm-lock.yaml',
      'tsconfig.json',
      '',
    ].join('\n'),
    'utf-8',
  );
  logger.success('Prettier config generated');
}

// ---------------------------------------------------------------------------
// EditorConfig
// ---------------------------------------------------------------------------

async function generateEditorConfig(root: string): Promise<void> {
  const content = [
    'root = true',
    '',
    '[*]',
    'indent_style = space',
    'indent_size = 2',
    'end_of_line = lf',
    'charset = utf-8',
    'trim_trailing_whitespace = true',
    'insert_final_newline = true',
  ].join('\n');

  await fs.writeFile(path.join(root, '.editorconfig'), content, 'utf-8');
  logger.success('EditorConfig generated');
}

// ---------------------------------------------------------------------------
// commitlint
// ---------------------------------------------------------------------------

async function generateCommitlint(
  root: string,
  stack: StackDetection,
  packageManager = 'pnpm',
): Promise<void> {
  const pkg = await readPkg(root);
  const devDeps: Record<string, string> = {
    ...(pkg.devDependencies as Record<string, string> | undefined),
    '@commitlint/cli': '^19.8.0',
    '@commitlint/config-conventional': '^19.8.0',
  };

  devDeps.husky = '^9.1.0';

  pkg.devDependencies = devDeps;

  const scripts = (pkg.scripts ?? {}) as Record<string, string>;
  scripts.prepare ??= 'husky';
  pkg.scripts = scripts;

  await writePkg(root, pkg);

  const isESM = pkg.type === 'module';
  const configName = isESM ? 'commitlint.config.cjs' : 'commitlint.config.js';
  const configContent = [
    "module.exports = { extends: ['@commitlint/config-conventional'] };",
    '',
  ].join('\n');

  await fs.writeFile(path.join(root, configName), configContent, 'utf-8');

  await fs.ensureDir(path.join(root, '.husky'));
  const hookContent = `${packageManager} exec commitlint --edit "$1"\n`;
  await fs.writeFile(path.join(root, '.husky', 'commit-msg'), hookContent, 'utf-8');

  if (!stack.hasGit) {
    logger.warn('No .git directory detected; commitlint hooks will activate after git init.');
  }

  logger.success('commitlint + husky generated');
}

// ---------------------------------------------------------------------------
// Helpers — reduce repeated readJson / writeJson boilerplate
// ---------------------------------------------------------------------------

async function readPkg(root: string): Promise<Record<string, unknown>> {
  return fs.readJson(path.join(root, 'package.json'));
}

async function writePkg(root: string, data: Record<string, unknown>): Promise<void> {
  const current = await readPkg(root);
  const devDependencies = data.devDependencies as Record<string, string>;
  for (const name of Object.keys(current.dependencies ?? {})) delete devDependencies[name];
  Object.assign(devDependencies, current.devDependencies);
  await fs.writeJson(path.join(root, 'package.json'), data, { spaces: 2 });
}
