import path from 'node:path';
import fs from 'fs-extra';
import type { ToolAdapter } from './types.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import { loadRuleSources } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { mergeMcpServers } from './shared.js';

export const traeAdapter: ToolAdapter = {
  id: 'trae',

  async applySkills(ctx, skills) {
    if (skills.length === 0) return;
    const dir = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.trae, 'rules');
    await fs.ensureDir(dir);

    for (const skill of skills) {
      const filePath = path.join(dir, `${skill.id}.md`);
      if (!(await fs.pathExists(filePath))) await fs.writeFile(filePath, skill.content, { flag: 'wx' });
    }
    logger.success('Trae: skills written to .trae/rules/');
  },

  async applyMcp(ctx, mcp) {
    if (mcp.length === 0) return;
    const configPath = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.trae, 'mcp.json');
    const result = await mergeMcpServers(configPath, mcp);
    logger.success(`Trae: added ${result.written} MCP server(s) to .trae/mcp.json`);
    if (result.preserved > 0) {
      logger.warn(`Trae: preserved ${result.preserved} existing MCP server(s)`);
    }
  },

  async applyRules(ctx) {
    const rulesDir = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.trae, 'rules');
    await fs.ensureDir(rulesDir);

    const rules = await loadRuleSources(ctx.framework, ctx);
    for (const rule of rules) {
      const filename = `${rule.category}-${rule.name}.md`;
      const file = path.join(rulesDir, filename);
      if (!(await fs.pathExists(file))) await fs.writeFile(file, rule.content + '\n', { flag: 'wx' });
    }
    logger.success('Trae: rules written to .trae/rules/');
  },
};
