import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'fs-extra';
import { initializeProject } from '../src/commands/init.js';
import type { ProjectProfile } from '../src/types/project-profile.js';

interface GoldenProject {
  framework: ProjectProfile['framework'];
  bundler: ProjectProfile['bundler'];
  router: ProjectProfile['router'];
  stateManagement: ProjectProfile['stateManagement'];
  requiredPaths: string[];
  forbiddenPaths: string[];
}

const fixturesPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'golden-projects.json',
);

const FORBIDDEN_CONTENT = [
  '<app-name>',
  'Scaffold Tree Template',
  'full template coming',
  'assert(true)',
];

async function readGeneratedText(projectPath: string): Promise<string> {
  const files = await fs.readdir(projectPath, { recursive: true });
  const textFiles = files.filter((file) =>
    /\.(?:c?js|mjs|json|md|mdc|ts|tsx|vue|ya?ml)$/.test(file),
  );
  return (await Promise.all(
    textFiles.map((file) => fs.readFile(path.join(projectPath, file), 'utf8')),
  )).join('\n');
}

test('React, Vue, and Next golden projects expose only truthful project contracts', async () => {
  const fixtures = await fs.readJson(fixturesPath) as GoldenProject[];

  for (const fixture of fixtures) {
    const projectPath = await fs.mkdtemp(
      path.join(os.tmpdir(), `fe-kit-golden-${fixture.framework}-`),
    );

    try {
      await initializeProject({
        projectName: `${fixture.framework}-golden`,
        projectPath,
        framework: fixture.framework,
        bundler: fixture.bundler,
        router: fixture.router,
        stateManagement: fixture.stateManagement,
        lintTools: ['eslint', 'prettier', 'editorconfig'],
        devTools: ['vscode'],
        skills: [],
        mcpServers: [],
        featureDomains: [],
      });

      for (const requiredPath of fixture.requiredPaths) {
        assert.equal(
          await fs.pathExists(path.join(projectPath, requiredPath)),
          true,
          `${fixture.framework} is missing ${requiredPath}`,
        );
      }
      for (const forbiddenPath of fixture.forbiddenPaths) {
        assert.equal(
          await fs.pathExists(path.join(projectPath, forbiddenPath)),
          false,
          `${fixture.framework} unexpectedly generated ${forbiddenPath}`,
        );
      }

      const pkg = await fs.readJson(path.join(projectPath, 'package.json'));
      assert.equal(
        pkg.scripts.verify,
        'pnpm run format:check && pnpm run lint && pnpm run typecheck && pnpm run test && pnpm run build',
      );
      assert.equal(pkg.engines.node, '>=20.19.0');
      assert.match(
        await fs.readFile(path.join(projectPath, 'eslint.config.mjs'), 'utf8'),
        /\n$/,
      );
      assert.match(
        await fs.readFile(path.join(projectPath, '.prettierignore'), 'utf8'),
        /^\.mcp\.json$/m,
      );

      const ci = await fs.readFile(path.join(projectPath, '.github', 'workflows', 'ci.yml'), 'utf8');
      assert.match(ci, /run: pnpm verify/);
      assert.doesNotMatch(ci, /run: pnpm run (?:lint|typecheck|test|build)/);

      const content = await readGeneratedText(projectPath);
      for (const forbidden of FORBIDDEN_CONTENT) {
        assert.doesNotMatch(content, new RegExp(forbidden.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      }
      if (fixture.framework === 'next') {
        assert.doesNotMatch(content, /React Router|src\/router\/index\.tsx/);
      }
      if (fixture.framework === 'vue') {
        assert.doesNotMatch(content, /page\.tsx/);
      }
    } finally {
      await fs.remove(projectPath);
    }
  }
});
