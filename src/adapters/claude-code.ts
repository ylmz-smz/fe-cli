import path from 'node:path';
import fs from 'fs-extra';
import type { ToolAdapter } from './types.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import { loadRuleSources } from '../core/rule-writers.js';
import { logger } from '../utils/logger.js';
import { copySkills, mergeMcpServers } from './shared.js';

export const claudeCodeAdapter: ToolAdapter = {
  id: 'claude-code',

  async applySkills(ctx, skills) {
    if (skills.length === 0) return;
    const skillsRoot = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS['claude-code'], 'skills');
    const result = await copySkills(skillsRoot, skills);
    if (result.written > 0) {
      logger.success(`Claude Code: wrote ${result.written} skill(s) to .claude/skills/`);
    } else {
      logger.info('Claude Code: no skill changes');
    }
    if (result.preserved > 0) {
      logger.warn(`Claude Code: preserved ${result.preserved} existing skill(s)`);
    }
  },

  async applyMcp(ctx, mcp) {
    if (mcp.length === 0) return;
    const configPath = path.join(ctx.projectRoot, '.mcp.json');
    const result = await mergeMcpServers(configPath, mcp);
    logger.success(`Claude Code: added ${result.written} MCP server(s) to .mcp.json`);
    if (result.preserved > 0) {
      logger.warn(`Claude Code: preserved ${result.preserved} existing MCP server(s)`);
    }
  },

  async applyRules(ctx) {
    const rulesDir = path.join(ctx.projectRoot, TOOL_CONFIG_PATHS['claude-code'], 'rules');
    await fs.ensureDir(rulesDir);

    const rules = await loadRuleSources(ctx.framework, ctx);
    for (const rule of rules) {
      const filename = `${rule.category}-${rule.name}.md`;
      await fs.writeFile(path.join(rulesDir, filename), rule.content + '\n', 'utf-8');
    }
    logger.success('Claude Code: rules written to .claude/rules/');
  },
};
