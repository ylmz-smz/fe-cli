import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { providers, readConfig, type Provider } from './registry.js';
import { gatewayStatus, listModels } from './gateway.js';
import { probeAcp } from './probe.js';
export { providers, getDefaultProvider, saveDefaultProvider } from './registry.js';

function searchDirs(): string[] {
  const dirs = [
    ...(process.env.PATH ?? '').split(path.delimiter),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    ...[
      '.local/bin',
      'Library/pnpm',
      '.opencode/bin',
      '.qoder/bin',
      '.bun/bin',
      '.npm-global/bin',
    ].map((dir) => path.join(os.homedir(), dir)),
  ];
  // Never run project-local bin shims when invoked via a package manager.
  return [
    ...new Set(
      dirs.filter((dir) => path.isAbsolute(dir) && !dir.split(path.sep).includes('node_modules')),
    ),
  ];
}

async function findExecutable(provider: Provider, dirs: string[]): Promise<string | undefined> {
  const cwd = await fs.realpath(process.cwd());
  for (const command of provider.commands) {
    const absolute = path.isAbsolute(command);
    for (const dir of absolute ? [path.dirname(command)] : dirs) {
      const file = absolute
        ? command
        : path.join(
            dir,
            process.platform === 'win32' && !command.endsWith('.exe') ? command + '.exe' : command,
          );
      if (
        file.split(path.sep).includes('node_modules') ||
        (process.platform === 'win32' && !file.endsWith('.exe'))
      )
        continue;
      try {
        const real = await fs.realpath(file);
        if (
          dir === cwd ||
          (cwd !== os.homedir() &&
            (dir.startsWith(cwd + path.sep) || real.startsWith(cwd + path.sep)))
        )
          continue;
        if (provider.id === 'cursor' && command === 'agent' && !real.includes('cursor-agent'))
          continue;
        await fs.access(file, fs.constants.X_OK);
        if ((await fs.stat(file)).isFile()) return file;
      } catch {
        // Missing or non-executable candidate. Continue down PATH.
      }
    }
  }
}

export async function discover(probe = false, id?: string, dirs = searchDirs()) {
  const config = await readConfig();
  const entries = config.providers ?? [];
  const commands: Provider[] = [...providers];
  for (const p of entries)
    if (p.type === 'acp')
      commands.push({ id: p.id, name: p.id, commands: [p.command], args: p.args });
  const selected = commands.filter((p) => id === undefined || p.id === id);
  const rows = await Promise.all(
    selected.map(async (provider) => {
      const file = await findExecutable(provider, dirs);
      const result =
        file && provider.args && probe
          ? await probeAcp(file, provider.args)
          : { status: file ? 'installed' : 'not-installed' };
      return {
        id: provider.id,
        name: provider.name,
        type: provider.args ? ('acp' as const) : ('cli' as const),
        source: providers.includes(provider) ? 'builtin' : 'custom',
        file: file ?? null,
        args: provider.args ?? null,
        ...result,
      };
    }),
  );
  // A bulk scan must never transmit gateway credentials, even with --probe.
  const gateways = await Promise.all(
    entries
      .filter((p) => p.type === 'gateway')
      .filter((p) => id === undefined || p.id === id)
      .map(async (gateway) => {
        const row = {
          ...gateway,
          name: gateway.id,
          source: 'custom',
          file: null,
          args: null,
          status: gatewayStatus(gateway),
        };
        if (!probe || !id || row.status !== 'configured') return row;
        try {
          const models = await listModels(gateway);
          if (!models.includes(gateway.model))
            return { ...row, status: 'model-missing', reason: 'Model not listed by /models.' };
          return { ...row, status: 'listed' };
        } catch (error) {
          return {
            ...row,
            status: 'error',
            reason: error instanceof Error ? error.message : 'Gateway test failed.',
          };
        }
      }),
  );
  if (id !== undefined && !rows.length && !gateways.length)
    throw new Error('Unknown provider: ' + id);
  return [...rows, ...gateways];
}
