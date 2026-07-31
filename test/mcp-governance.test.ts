import test from 'node:test';
import assert from 'node:assert/strict';
import { getMcpById, getMcpCatalog } from '../src/mcp/catalog.js';
import { validateMcpPreflight } from '../src/mcp/preflight.js';

test('MCP catalog uses pinned packages without secret placeholders', () => {
  const serialized = JSON.stringify(getMcpCatalog());

  assert.doesNotMatch(serialized, /@latest/);
  assert.doesNotMatch(serialized, /<[^>]*(key|token|secret)[^>]*>/i);
  assert.deepEqual(getMcpCatalog().map((server) => server.id), ['context7', 'exa-search']);

  for (const server of getMcpCatalog()) {
    assert.equal(server.permissionLevel, 'network-read');
    assert.equal(server.requiresNetwork, true);
    assert.ok(server.supportedTools.length > 0);
  }
});

test('MCP preflight blocks missing environment variables before writing', async () => {
  const exa = getMcpById('exa-search');
  assert.ok(exa);
  let checkedWritable = false;

  await assert.rejects(
    validateMcpPreflight('/tmp/project', ['qoder'], [exa], {
      env: {},
      commandExists: () => true,
      checkWritable: async () => {
        checkedWritable = true;
      },
    }),
    /EXA_API_KEY.*secrets are not written/,
  );
  assert.equal(checkedWritable, false);
});

test('MCP preflight checks commands, supported tools, and write access', async () => {
  const context7 = getMcpById('context7');
  assert.ok(context7);

  await assert.rejects(
    validateMcpPreflight('/tmp/project', ['qoder'], [context7], {
      commandExists: () => false,
    }),
    /requires command "npx"/,
  );

  await assert.rejects(
    validateMcpPreflight('/tmp/project', ['idea'], [context7], {
      commandExists: () => true,
    }),
    /does not support the selected tools/,
  );

  await assert.rejects(
    validateMcpPreflight('/tmp/project', ['qoder'], [context7], {
      commandExists: () => true,
      checkWritable: async () => {
        throw new Error('read only');
      },
    }),
    /not writable/,
  );
});
