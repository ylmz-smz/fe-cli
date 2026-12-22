import path from 'node:path';
import fs from 'fs-extra';
import type { DevToolId } from '../constants/tools.js';
import { DEV_TOOL_LABELS } from '../constants/tools.js';
import { logger } from '../utils/logger.js';
import { TOOL_CONFIG_PATHS } from '../core/paths.js';
import type { McpSelection, SkillSelection } from './types.js';
import { readJsonSafe, writeJsonSafe } from '../utils/fs.js';

function skillsDir(root: string, tool: DevToolId) {
  return path.join(root, tool === 'vscode' ? '.github' : TOOL_CONFIG_PATHS[tool], 'skills');
}

export function skillTarget(root: string, tool: DevToolId, id: string) {
  if (!/^[a-z0-9_-]+$/i.test(id)) return;
  if (tool === 'trae') return path.join(root, TOOL_CONFIG_PATHS[tool], 'rules', id + '.md');
  if (tool !== 'idea') return path.join(skillsDir(root, tool), id, 'SKILL.md');
}

export function mcpTarget(root: string, tool: DevToolId) {
  const nested = ['vscode', 'cursor', 'trae'].includes(tool);
  return {
    file: nested
      ? path.join(root, TOOL_CONFIG_PATHS[tool], 'mcp.json')
      : path.join(root, '.mcp.json'),
    section: tool === 'vscode' ? 'servers' : 'mcpServers',
  };
}

export async function readMcpConfig(file: string, section: string) {
  const config = await readJsonSafe<Record<string, unknown>>(file);
  if (config === undefined) return {};
  if (
    !config ||
    typeof config !== 'object' ||
    Array.isArray(config) ||
    (section in config &&
      (!config[section] || typeof config[section] !== 'object' || Array.isArray(config[section])))
  ) {
    throw new Error('Invalid MCP configuration in ' + file);
  }
  return config;
}

export async function installProjectSkills(
  root: string,
  tool: DevToolId,
  skills: SkillSelection[],
) {
  if (!skills.length) return;
  if (tool === 'trae' || tool === 'idea') throw new Error('Invalid native skill target: ' + tool);
  const { written, preserved } = await copySkills(skillsDir(root, tool), skills);
  logger.info(
    DEV_TOOL_LABELS[tool] + ': ' + written + ' skills added, ' + preserved + ' preserved',
  );
}

export async function copySkills(
  skillsRoot: string,
  skills: SkillSelection[],
): Promise<{ written: number; preserved: number }> {
  await fs.ensureDir(skillsRoot);
  let written = 0;
  let preserved = 0;

  for (const skill of skills) {
    const targetDir = path.join(skillsRoot, skill.id);
    if (await fs.pathExists(targetDir)) {
      if (!(await fs.pathExists(path.join(targetDir, 'SKILL.md')))) {
        throw new Error('Incomplete skill directory: ' + targetDir);
      }
      preserved += 1;
      continue;
    }

    await fs.ensureDir(targetDir);
    if (skill.sourcePath) {
      await fs.copy(path.dirname(skill.sourcePath), targetDir);
    } else {
      await fs.writeFile(path.join(targetDir, 'SKILL.md'), skill.content, 'utf-8');
    }
    written += 1;
  }

  return { written, preserved };
}

export async function mergeMcpServers(
  configPath: string,
  mcp: McpSelection[],
  section = 'mcpServers',
): Promise<{ written: number; preserved: number }> {
  const existing = await readMcpConfig(configPath, section);
  const mcpServers =
    existing[section] && typeof existing[section] === 'object' && !Array.isArray(existing[section])
      ? { ...(existing[section] as Record<string, unknown>) }
      : {};
  let written = 0;
  let preserved = 0;

  for (const server of mcp) {
    if (Object.hasOwn(mcpServers, server.id)) {
      preserved += 1;
    } else {
      mcpServers[server.id] = server.config;
      written += 1;
    }
  }

  if (written) await writeJsonSafe(configPath, { ...existing, [section]: mcpServers });
  return { written, preserved };
}
