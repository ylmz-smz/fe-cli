import path from 'node:path';
import fs from 'fs-extra';
import type { McpSelection, SkillSelection } from './types.js';
import { mergeConfig } from '../core/merge-config.js';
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
): Promise<void> {
  const existing = (await readJsonSafe<Record<string, unknown>>(configPath)) ?? {};
  const mcpServers = (existing.mcpServers as Record<string, unknown>) ?? {};

  for (const server of mcp) {
    mcpServers[server.id] = server.config;
  }

  await writeJsonSafe(configPath, mergeConfig(existing, { mcpServers }));
}
