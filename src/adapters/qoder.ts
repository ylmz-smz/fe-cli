import path from 'node:path';
import type { ToolAdapter } from './types.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import { writeQoderRules } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { copySkills, mergeMcpServers } from './shared.js';

export const qoderAdapter: ToolAdapter = {
  id: 'qoder',

  async applySkills(ctx, skills) {
    if (skills.length === 0) return;
    const skillsRoot = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS.qoder, 'skills');
    const result = await copySkills(skillsRoot, skills);
    if (result.written > 0) {
      logger.success(`Qoder: wrote ${result.written} skill(s) to .qoder/skills/`);
    } else {
      logger.info('Qoder: no skill changes');
    }
    if (result.preserved > 0) {
      logger.warn(`Qoder: preserved ${result.preserved} existing skill(s)`);
    }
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
