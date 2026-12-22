import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';
import type { Framework } from '../constants/frameworks.js';
import type { StackFramework } from './detect-stack.js';
import { sourceGroups } from './project-files.js';
import { logger } from '../utils/logger.js';
import type { Router, StateManagement } from '../types/project-profile.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function rulesSourceDir(): string {
  const candidates = [
    // Built output: dist/rules (when bundled into dist/cli.mjs)
    path.resolve(__dirname, 'rules'),
    // Built output: dist/rules (when running from dist/core/*)
    path.resolve(__dirname, '..', 'rules'),
    // Source repo: src/rules (when running from src/core/*)
    path.resolve(__dirname, '..', '..', 'src', 'rules'),
    // Fallback for running from repo root without a build
    path.resolve(process.cwd(), 'src', 'rules'),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }

  return candidates[0];
}

export interface RuleFile {
  /** Filename stem, e.g. "typescript" */
  name: string;
  /** Category: "common", "react", or "vue" */
  category: string;
  /** Raw markdown body (no frontmatter) */
  content: string;
  scope?: string;
}

export interface RuleCapabilities {
  directories?: string[];
  routeFiles?: string[];
  vue2?: boolean;
  hasTypeScript?: boolean;
  router?: Router;
  stateManagement?: StateManagement;
}

export function selectedRuleCategories(
  framework: Framework | StackFramework,
  capabilities?: RuleCapabilities,
): string[] {
  const categories = capabilities?.hasTypeScript === false ? [] : ['common'];
  if (capabilities?.vue2) return categories;
  if (framework === 'vue' || framework === 'nuxt') categories.push('vue');
  if (framework === 'react' || framework === 'next') categories.push('react');
  if (
    framework === 'next' &&
    (!capabilities?.directories ||
      capabilities.directories.some((dir) => dir === 'app' || dir === 'src/app'))
  )
    categories.push('next');

  if (capabilities?.router && capabilities.router !== 'none') {
    categories.push(capabilities.router);
  }
  if (capabilities?.stateManagement && capabilities.stateManagement !== 'none') {
    categories.push(capabilities.stateManagement);
  }

  return categories;
}

function stripFrontmatter(raw: string): string {
  if (!raw.startsWith('---')) return raw.trim();
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return raw.trim();
  return raw
    .slice(end + '\n---'.length)
    .replace(/^\s*\n+/, '')
    .trimEnd();
}

export async function loadRuleSources(
  framework: Framework | StackFramework,
  capabilities?: RuleCapabilities,
): Promise<RuleFile[]> {
  const srcBase = rulesSourceDir();
  if (!(await fs.pathExists(srcBase))) {
    logger.warn(`Rules source directory not found: ${srcBase}`);
    return [];
  }
  const dirs = selectedRuleCategories(framework, capabilities).map((category) => ({
    dir: path.join(srcBase, category),
    category,
  }));

  const rules: RuleFile[] = [];
  for (const { dir, category } of dirs) {
    if (!(await fs.pathExists(dir))) continue;
    const files = await fs.readdir(dir);
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (ext !== '.md' && ext !== '.mdc') continue;
      const name = path.basename(file, ext);
      const raw = await fs.readFile(path.join(dir, file), 'utf-8');
      const candidates =
        category === 'next'
          ? ['app', 'src/app']
          : category.endsWith('-router')
            ? sourceGroups.routes
            : category === capabilities?.stateManagement
              ? sourceGroups.stores
              : [];
      const registration = category.endsWith('-router') ? capabilities?.routeFiles?.[0] : undefined;
      const directory =
        candidates.find((dir) => registration?.startsWith(dir + '/')) ??
        candidates.find((dir) => capabilities?.directories?.includes(dir));
      const scope =
        registration && (!directory || !registration.startsWith(directory + '/'))
          ? registration
          : directory;
      const routeLocation =
        registration ??
        (directory && directory + '/') ??
        (!capabilities?.directories && 'src/router/');
      const content = stripFrontmatter(raw)
        .replaceAll(
          '{{routeLocation}}',
          routeLocation ? '`' + routeLocation + '`' : 'the active router module',
        )
        .replaceAll('{{appRoot}}', directory ?? 'app')
        .replaceAll('{{jsxExtension}}', capabilities?.hasTypeScript === false ? 'jsx' : 'tsx')
        .replaceAll(
          '`src/stores/`',
          directory
            ? '`' + directory + '/`'
            : capabilities?.directories
              ? 'the existing state module'
              : '`src/stores/`',
        );
      rules.push({
        name,
        scope,
        category,
        content,
      });
    }
  }
  return rules;
}

function toMdcContent(rule: RuleFile, globs?: string[]): string {
  const globLine = globs ? `globs: ${JSON.stringify(globs)}` : '';
  const lines = [
    '---',
    `description: ${rule.category}/${rule.name} conventions`,
    ...(globLine ? [globLine] : []),
    'alwaysApply: false',
    '---',
    '',
    rule.content,
    '',
  ];
  return lines.join('\n');
}

function toQoderContent(rule: RuleFile): string {
  const globs = ruleGlobs(rule);
  return [
    '---',
    'trigger: glob',
    'glob:',
    ...globs.map((glob) => `  - ${JSON.stringify(glob)}`),
    '---',
    '',
    rule.content,
    '',
  ].join('\n');
}

function ruleGlobs(rule: RuleFile): string[] {
  const globs: Record<string, string[]> = {
    common: ['**/*.{ts,tsx,vue}'],
    react: ['**/*.{ts,tsx,js,jsx}'],
    'react-router': ['src/router/**/*.{ts,tsx}'],
    vue: ['**/*.{ts,js,vue}'],
    'vue-router': ['src/router/**/*.{ts,vue}'],
    pinia: ['src/stores/**/*.{ts,vue}'],
    vuex: ['src/stores/**/*.{ts,vue}'],
    next: ['app/**/*.{ts,tsx}'],
    'redux-toolkit': ['src/stores/**/*.{ts,tsx}'],
    zustand: ['src/stores/**/*.{ts,tsx}'],
    mobx: ['src/stores/**/*.{ts,tsx}'],
  };
  if (rule.scope && /\.[cm]?[jt]sx?$/.test(rule.scope)) return [rule.scope];
  if (rule.scope) return [rule.scope + '/**/*.{ts,tsx,js,jsx,vue}'];
  return globs[rule.category] ?? ['**/*'];
}

export async function writeCursorRules(
  projectRoot: string,
  framework: Framework | StackFramework,
  capabilities?: RuleCapabilities,
): Promise<void> {
  const rules = await loadRuleSources(framework, capabilities);
  const dir = path.join(projectRoot, '.cursor', 'rules');
  await fs.ensureDir(dir);

  for (const rule of rules) {
    const filename = `${rule.category}-${rule.name}.mdc`;
    const file = path.join(dir, filename);
    if (!(await fs.pathExists(file)))
      await fs.writeFile(file, toMdcContent(rule, ruleGlobs(rule)), { flag: 'wx' });
  }
}

export async function writeQoderRules(
  projectRoot: string,
  framework: Framework | StackFramework,
  capabilities?: RuleCapabilities,
): Promise<{ written: number; preserved: number }> {
  const rules = await loadRuleSources(framework, capabilities);
  const dir = path.join(projectRoot, '.qoder', 'rules');
  await fs.ensureDir(dir);
  let written = 0;
  let preserved = 0;

  for (const rule of rules) {
    const filePath = path.join(dir, `${rule.category}-${rule.name}.md`);
    const content = toQoderContent(rule);
    if (await fs.pathExists(filePath)) {
      if ((await fs.readFile(filePath, 'utf-8')) !== content) {
        preserved += 1;
      }
      continue;
    }
    await fs.writeFile(filePath, content, { flag: 'wx' });
    written += 1;
  }

  return { written, preserved };
}

export async function writeCodeBuddyRules(
  projectRoot: string,
  framework: Framework | StackFramework,
  capabilities?: RuleCapabilities,
): Promise<void> {
  const rules = await loadRuleSources(framework, capabilities);
  const dir = path.join(projectRoot, '.codebuddy', 'rules');
  await fs.ensureDir(dir);

  for (const rule of rules) {
    const filename = `${rule.category}-${rule.name}.mdc`;
    const file = path.join(dir, filename);
    if (!(await fs.pathExists(file)))
      await fs.writeFile(file, toMdcContent(rule, ruleGlobs(rule)), { flag: 'wx' });
  }
}

export async function writeCopilotInstructions(
  projectRoot: string,
  framework: Framework | StackFramework,
  capabilities?: RuleCapabilities,
): Promise<void> {
  const rules = await loadRuleSources(framework, capabilities);
  const dir = path.join(projectRoot, '.github', 'instructions');
  await fs.ensureDir(dir);

  for (const rule of rules) {
    const target = path.join(dir, `${rule.category}-${rule.name}.instructions.md`);
    if (await fs.pathExists(target)) continue;
    const content = [
      '---',
      `applyTo: ${JSON.stringify(ruleGlobs(rule).join(','))}`,
      '---',
      '',
      rule.content,
      '',
    ].join('\n');
    await fs.writeFile(target, content, { flag: 'wx' });
  }
}
