import path from 'node:path';
import type { ToolAdapter } from './types.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import { writeCursorRules } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { mergeMcpServers } from './shared.js';

export const cursorAdapter: ToolAdapter = {
  id: 'cursor',

  async applySkills(_ctx, skills) {
    if (skills.length === 0) return;
    logger.info('Cursor: skills are applied through rules; no separate skills directory is needed.');
  },

  async applyMcp(ctx, mcp) {
    if (mcp.length === 0) return;
    const configPath = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.cursor, 'mcp.json');
    const result = await mergeMcpServers(configPath, mcp);
    logger.success(`Cursor: added ${result.written} MCP server(s) to .cursor/mcp.json`);
    if (result.preserved > 0) {
      logger.warn(`Cursor: preserved ${result.preserved} existing MCP server(s)`);
    }
  },

  async applyRules(ctx) {
    await writeCursorRules(ctx.projectRoot, ctx.framework, ctx);
    logger.success('Cursor: rules written to .cursor/rules/*.mdc');
  },
};
