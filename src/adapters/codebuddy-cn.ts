import type { ToolAdapter } from './types.js';
import path from 'node:path';
import { writeCodeBuddyRules } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { mergeMcpServers } from './shared.js';

export const codebuddyCnAdapter: ToolAdapter = {
  id: 'codebuddy-cn',

  async applySkills(_ctx, skills) {
    if (skills.length === 0) return;
    logger.info('CodeBuddy: skills are applied through rules; no separate skills directory is needed.');
  },

  async applyMcp(ctx, mcp) {
    if (mcp.length === 0) return;
    const configPath = path.join(ctx.projectRoot, '.mcp.json');
    const result = await mergeMcpServers(configPath, mcp);
    logger.success(`CodeBuddy: added ${result.written} MCP server(s) to .mcp.json`);
    if (result.preserved > 0) {
      logger.warn(`CodeBuddy: preserved ${result.preserved} existing MCP server(s)`);
    }
  },

  async applyRules(ctx) {
    await writeCodeBuddyRules(ctx.projectRoot, ctx.framework, ctx);
    logger.success('CodeBuddy: rules written to .codebuddy/rules/*.mdc');
  },
};
