import path from 'node:path';
import fs from 'fs-extra';
import type { ToolAdapter } from './types.js';
import { readJsonSafe, writeJsonSafe } from '../utils/fs.js';
import { writeCopilotInstructions } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import { installProjectSkills, mergeMcpServers } from './shared.js';

export const vscodeAdapter: ToolAdapter = {
  id: 'vscode',

  async applySkills(ctx, skills) {
    await installProjectSkills(ctx.projectRoot, 'vscode', skills);
  },

  async applyMcp(ctx, mcp) {
    if (mcp.length === 0) return;
    const dir = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.vscode);
    await fs.ensureDir(dir);

    const configPath = path.join(dir, 'mcp.json');
    const result = await mergeMcpServers(configPath, mcp, 'servers');
    logger.success(`VS Code: added ${result.written} MCP server(s) to .vscode/mcp.json`);
    if (result.preserved > 0) {
      logger.warn(`VS Code: preserved ${result.preserved} existing MCP server(s)`);
    }
  },

  async applyRules(ctx) {
    if (ctx.aiOnly) {
      await writeCopilotInstructions(ctx.projectRoot, ctx.framework, ctx);
      return;
    }
    const dir = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.vscode);
    await fs.ensureDir(dir);

    const extensionsPath = path.join(dir, 'extensions.json');
    const existing = (await readJsonSafe<{ recommendations?: string[] }>(extensionsPath)) ?? {};
    const recs = new Set(existing.recommendations ?? []);

    const recommended = [
      'dbaeumer.vscode-eslint',
      'esbenp.prettier-vscode',
      'stylelint.vscode-stylelint',
    ];
    if (ctx.framework === 'vue') recommended.push('Vue.volar');
    for (const ext of recommended) recs.add(ext);

    await writeJsonSafe(extensionsPath, { ...existing, recommendations: [...recs] });

    await writeCopilotInstructions(ctx.projectRoot, ctx.framework, ctx);
    logger.success('VS Code: extensions.json and .github/instructions/ configured');
  },
};
