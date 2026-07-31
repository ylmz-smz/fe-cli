import path from 'node:path';
import fs from 'fs-extra';
import type { McpSelection, SkillSelection } from './types.js';
import { readJsonSafe, writeJsonSafe } from '../utils/fs.js';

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
  const existing = (await readJsonSafe<Record<string, unknown>>(configPath)) ?? {};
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

  await writeJsonSafe(configPath, { ...existing, [section]: mcpServers });
  return { written, preserved };
}
