import test from 'node:test';
import assert from 'node:assert/strict';
import { runEnhancePrompts } from '../src/prompts/enhance-prompts.js';
import type { StackDetection } from '../src/core/detect-stack.js';

const stack: StackDetection = {
  name: 'demo',
  projectKind: 'frontend',
  framework: 'react',
  bundler: 'vite',
  hasTypeScript: true,
  hasGit: true,
};

test('runEnhancePrompts supports non-interactive mode with explicit options', async () => {
  const result = await runEnhancePrompts(
    stack,
    undefined,
    {
      devTools: ['vscode'],
      qualityTools: ['eslint', 'prettier'],
      skills: [],
      mcpServers: [],
      yes: true,
    },
  );

  assert.ok(result);
  assert.deepEqual(result.devTools, ['vscode']);
  assert.deepEqual(result.qualityTools, ['eslint', 'prettier']);
});

test('runEnhancePrompts defaults to Qoder when no saved selection exists', async () => {
  const result = await runEnhancePrompts(stack, undefined, { yes: true });

  assert.ok(result);
  assert.deepEqual(result.devTools, ['qoder']);
  assert.deepEqual(result.skills, [
    'design-taste-frontend',
    'frontend-patterns',
  ]);
});

test('runEnhancePrompts preserves saved skills instead of replacing them with recommendations', async () => {
  const result = await runEnhancePrompts(
    stack,
    {
      devTools: ['qoder'],
      qualityTools: ['eslint'],
      skills: ['tdd-workflow'],
      mcpServers: [],
      hasSavedDevTools: true,
      hasSavedQualityTools: true,
      hasSavedSkills: true,
      hasSavedMcpServers: true,
    },
    { yes: true },
  );

  assert.ok(result);
  assert.deepEqual(result.skills, ['tdd-workflow']);
});
