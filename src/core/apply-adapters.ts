import type { AdapterContext, SkillSelection, McpSelection } from '../adapters/types.js';
import path from 'node:path';
import fs from 'fs-extra';
import { mcpTarget, readMcpConfig, skillTarget } from '../adapters/shared.js';
import type { DevToolId } from '../constants/tools.js';
import { getAdapters } from '../adapters/registry.js';
import { getSkillById } from '../skills/catalog.js';
import { getMcpById } from '../mcp/catalog.js';
import { validateMcpPreflight } from '../mcp/preflight.js';
import { TOOL_CONFIG_PATHS } from './paths.js';
import { logger } from '../utils/logger.js';

export interface AdapterInput extends Omit<AdapterContext, 'projectRoot'> {
  devTools: DevToolId[];
  skills: string[];
  mcpServers: string[];
}

export async function prepareAdapters(projectRoot: string, input: AdapterInput) {
  const adapters = getAdapters(input.devTools);
  const ctx: AdapterContext = { ...input, projectRoot };

  const skills: SkillSelection[] = input.skills
    .map(getSkillById)
    .filter((s): s is SkillSelection => s !== undefined);

  const mcp: McpSelection[] = input.mcpServers
    .map(getMcpById)
    .filter((m): m is McpSelection => m !== undefined);
  const preflight = await validateMcpPreflight(projectRoot, input.devTools, mcp);
  if (preflight.networkServers.length > 0) {
    logger.info(`MCP network access required: ${preflight.networkServers.join(', ')}`);
  }

  const checkPath = (relative: string) => {
    let dest = projectRoot;
    for (const part of relative.split(path.sep)) {
      dest = path.join(dest, part);
      if (fs.lstatSync(dest, { throwIfNoEntry: false })?.isSymbolicLink()) {
        throw new Error('Refusing to write through a symbolic link: ' + dest);
      }
    }
  };
  checkPath('AGENTS.md');
  if (!input.aiOnly) checkPath(path.join('.github', 'copilot-instructions.md'));
  for (const meta of ['project', 'tools', 'skills', 'mcp'])
    checkPath(path.join('.fe-kit', meta + '.json'));
  for (const tool of input.devTools) {
    const dir = TOOL_CONFIG_PATHS[tool];
    checkPath(path.join(dir, 'rules'));
    checkPath(path.join(dir, 'skills'));
    if (tool === 'idea') checkPath(path.join(dir, 'fe-kit', 'rules'));
    if (tool === 'vscode') {
      checkPath(path.join('.github', 'instructions'));
      if (!input.aiOnly) checkPath(path.join(dir, 'extensions.json'));
    }
    if (mcp.some((server) => server.supportedTools.includes(tool))) {
      const { file, section } = mcpTarget(projectRoot, tool);
      checkPath(path.relative(projectRoot, file));
      await readMcpConfig(file, section);
    }
    for (const skill of skills) {
      const target = skillTarget(projectRoot, tool, skill.id);
      if (target) checkPath(path.relative(projectRoot, target));
      if (!target) {
        logger.warn(tool + ': no skill output for ' + skill.id);
      } else if (
        tool !== 'trae' &&
        (await fs.pathExists(path.dirname(target))) &&
        !(await fs.pathExists(target))
      ) {
        throw new Error('Incomplete skill directory: ' + path.dirname(target));
      }
    }
  }

  return async () => {
    for (const adapter of adapters) {
      logger.step(`Applying config for ${adapter.id}...`);
      await adapter.applySkills(
        ctx,
        skills.filter((skill) => skillTarget(projectRoot, adapter.id, skill.id)),
      );
      await adapter.applyMcp(
        ctx,
        mcp.filter((server) => server.supportedTools.includes(adapter.id)),
      );
      await adapter.applyRules(ctx);
    }
  };
}

export async function applyAdapters(projectRoot: string, input: AdapterInput) {
  const apply = await prepareAdapters(projectRoot, input);
  await apply();
}
