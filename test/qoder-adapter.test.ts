import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { qoderAdapter } from '../src/adapters/qoder.js';
import { getMcpById } from '../src/mcp/catalog.js';

test('Qoder adapter writes rules, copies complete skills, and merges MCP config', async () => {
  const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-qoder-'));
  const sourceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-qoder-skill-'));
  const sourcePath = path.join(sourceRoot, 'SKILL.md');
  const targetSkill = path.join(projectRoot, '.qoder', 'skills', 'demo-skill');

  try {
    await fs.writeFile(sourcePath, '# Demo skill\n', 'utf8');
    await fs.ensureDir(path.join(sourceRoot, 'references'));
    await fs.writeFile(path.join(sourceRoot, 'references', 'guide.md'), '# Guide\n', 'utf8');
    await fs.writeJson(path.join(projectRoot, '.mcp.json'), {
      custom: true,
      mcpServers: { existing: { command: 'existing-server' } },
    });

    const ctx = { projectRoot, framework: 'react' as const };
    const skills = [{
      id: 'demo-skill',
      label: 'Demo Skill',
      content: '# Demo skill',
      sourcePath,
    }];
    const context7 = getMcpById('context7');
    assert.ok(context7);
    const mcp = [context7];

    await qoderAdapter.applySkills(ctx, skills);
    await qoderAdapter.applyMcp(ctx, mcp);
    await qoderAdapter.applyRules(ctx);

    assert.equal(await fs.pathExists(path.join(targetSkill, 'SKILL.md')), true);
    assert.equal(await fs.pathExists(path.join(targetSkill, 'references', 'guide.md')), true);

    const rules = await fs.readdir(path.join(projectRoot, '.qoder', 'rules'));
    assert.ok(rules.includes('common-typescript.md'));
    assert.ok(rules.includes('react-component-conventions.md'));
    const rule = await fs.readFile(
      path.join(projectRoot, '.qoder', 'rules', 'common-typescript.md'),
      'utf8',
    );
    assert.match(rule, /^---\ntrigger: glob\nglob:\n/);

    const mcpConfig = await fs.readJson(path.join(projectRoot, '.mcp.json'));
    assert.equal(mcpConfig.custom, true);
    assert.equal(mcpConfig.mcpServers.existing.command, 'existing-server');
    assert.equal(mcpConfig.mcpServers.context7.command, 'npx');
    mcpConfig.mcpServers.context7.command = 'team-context7';
    await fs.writeJson(path.join(projectRoot, '.mcp.json'), mcpConfig);
    await qoderAdapter.applyMcp(ctx, mcp);
    const repeatedMcpConfig = await fs.readJson(path.join(projectRoot, '.mcp.json'));
    assert.equal(repeatedMcpConfig.mcpServers.context7.command, 'team-context7');

    await fs.writeFile(path.join(targetSkill, 'SKILL.md'), '# Team customization\n', 'utf8');
    await fs.writeFile(
      path.join(projectRoot, '.qoder', 'rules', 'common-typescript.md'),
      '# Team rule\n',
      'utf8',
    );
    await qoderAdapter.applySkills(ctx, skills);
    await qoderAdapter.applyRules(ctx);
    assert.equal(
      await fs.readFile(path.join(targetSkill, 'SKILL.md'), 'utf8'),
      '# Team customization\n',
    );
    assert.equal(
      await fs.readFile(
        path.join(projectRoot, '.qoder', 'rules', 'common-typescript.md'),
        'utf8',
      ),
      '# Team rule\n',
    );
  } finally {
    await fs.remove(projectRoot);
    await fs.remove(sourceRoot);
  }
});

test('Qoder adapter refuses to overwrite malformed MCP JSON', async () => {
  const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-qoder-json-'));
  const configPath = path.join(projectRoot, '.mcp.json');

  try {
    await fs.writeFile(configPath, '{ invalid json', 'utf8');
    const context7 = getMcpById('context7');
    assert.ok(context7);

    await assert.rejects(
      qoderAdapter.applyMcp(
        { projectRoot, framework: 'react' },
        [context7],
      ),
      /Invalid JSON/,
    );
    assert.equal(await fs.readFile(configPath, 'utf8'), '{ invalid json');
  } finally {
    await fs.remove(projectRoot);
  }
});
