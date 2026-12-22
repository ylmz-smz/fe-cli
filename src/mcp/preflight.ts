import path from 'node:path';
import { constants } from 'node:fs';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import type { McpSelection } from '../adapters/types.js';
import type { DevToolId } from '../constants/tools.js';

interface McpPreflightOptions {
  env?: NodeJS.ProcessEnv;
  commandExists?: (command: string) => boolean;
  checkWritable?: (projectRoot: string) => Promise<void>;
}

export interface McpPreflightResult {
  networkServers: string[];
}

function commandExists(command: string): boolean {
  return spawnSync(command, ['--version'], { stdio: 'ignore' }).status === 0;
}

async function checkWritable(projectRoot: string): Promise<void> {
  let dir = path.resolve(projectRoot);
  while (!(await fs.pathExists(dir)) && dir !== path.dirname(dir)) dir = path.dirname(dir);
  await fs.access(dir, constants.W_OK);
}

export async function validateMcpPreflight(
  projectRoot: string,
  devTools: readonly DevToolId[],
  servers: readonly McpSelection[],
  options: McpPreflightOptions = {},
): Promise<McpPreflightResult> {
  if (servers.length === 0) return { networkServers: [] };

  const env = options.env ?? process.env;
  const hasCommand = options.commandExists ?? commandExists;
  const assertWritable = options.checkWritable ?? checkWritable;

  for (const server of servers) {
    if (!devTools.some((tool) => server.supportedTools.includes(tool))) {
      throw new Error(
        `MCP ${server.id} does not support the selected tools. Supported: ${server.supportedTools.join(', ')}.`,
      );
    }

    const missingEnv = server.requiredEnv.filter((name) => !env[name]?.trim());
    if (missingEnv.length > 0) {
      throw new Error(
        `MCP ${server.id} requires environment variable${missingEnv.length > 1 ? 's' : ''}: ${missingEnv.join(', ')}. Set ${missingEnv.join(', ')} in the shell before running fe-kit again; secrets are not written to project files.`,
      );
    }

    if (!hasCommand(server.command)) {
      throw new Error(
        `MCP ${server.id} requires command "${server.command}" in PATH. Install Node.js/npm or choose another MCP.`,
      );
    }
  }

  try {
    await assertWritable(projectRoot);
  } catch {
    throw new Error(`MCP configuration target is not writable: ${projectRoot}`);
  }

  return {
    networkServers: servers.filter((server) => server.requiresNetwork).map((server) => server.id),
  };
}
