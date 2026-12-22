import path from 'node:path';
import type { ToolAdapter } from './types.js';
import { writeQoderRules } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { installProjectSkills, mergeMcpServers } from './shared.js';

export const qoderAdapter: ToolAdapter = {
  id: 'qoder',

  async applySkills(ctx, skills) {
    await installProjectSkills(ctx.projectRoot, 'qoder', skills);
  },

  async applyMcp(ctx, mcp) {
    if (mcp.length === 0) return;
    const result = await mergeMcpServers(path.join(ctx.projectRoot, '.mcp.json'), mcp);
    logger.success(`Qoder: added ${result.written} MCP server(s) to .mcp.json`);
    if (result.preserved > 0) {
      logger.warn(`Qoder: preserved ${result.preserved} existing MCP server(s)`);
    }
  },

  async applyRules(ctx) {
    const result = await writeQoderRules(ctx.projectRoot, ctx.framework, ctx);
    if (result.written > 0) {
      logger.success(`Qoder: wrote ${result.written} rule(s) to .qoder/rules/`);
    } else {
      logger.info('Qoder: no rule changes');
    }
    if (result.preserved > 0) {
      logger.warn(`Qoder: preserved ${result.preserved} customized rule(s)`);
    }
  },
};
