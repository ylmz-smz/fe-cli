import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { CLI_VERSION } from '../constants/meta.js';

interface ProbeResult {
  status: 'compatible' | 'unsupported' | 'error' | 'timeout';
  reason?: string;
  protocolVersion?: number;
  capabilities?: string[];
  authMethods?: number;
}

// Only initialize. No authentication, project session, prompt or client tools.
export async function probeAcp(
  file: string,
  args: string[],
  timeout = 15000,
): Promise<ProbeResult> {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'fe-kit-acp-'));
  try {
    return await new Promise<ProbeResult>((resolve) => {
      const group = process.platform !== 'win32';
      const child = spawn(file, args, {
        cwd: home,
        detached: group,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: {
          HOME: home,
          USERPROFILE: home,
          TMPDIR: home,
          TEMP: home,
          TMP: home,
          PATH: [path.dirname(file), path.dirname(process.execPath), '/usr/bin', '/bin'].join(
            path.delimiter,
          ),
          SystemRoot: process.env.SystemRoot,
          XDG_CONFIG_HOME: path.join(home, '.config'),
          XDG_DATA_HOME: path.join(home, '.local/share'),
          XDG_CACHE_HOME: path.join(home, '.cache'),
          NO_COLOR: '1',
          LANG: 'en_US.UTF-8',
          OPENCODE_DISABLE_AUTOUPDATE: 'true',
          OPENCODE_DISABLE_MODELS_FETCH: 'true',
          OPENCODE_DISABLE_DEFAULT_PLUGINS: 'true',
        },
      });
      let outcome: ProbeResult | undefined;
      let force: NodeJS.Timeout | undefined;
      const timer = setTimeout(() => finish({ status: 'timeout' }), timeout);
      function terminate(signal: NodeJS.Signals) {
        if (!child.pid) return;
        try {
          if (group) process.kill(-child.pid, signal);
          else child.kill(signal);
        } catch {
          /* Already exited. */
        }
      }
      function finish(result: ProbeResult) {
        if (outcome) return;
        outcome = result;
        terminate('SIGTERM');
        force = setTimeout(() => terminate('SIGKILL'), 750);
      }
      child.once('error', () => finish({ status: 'error', reason: 'Could not start agent' }));
      child.once('close', () => {
        clearTimeout(timer);
        clearTimeout(force);
        resolve(outcome ?? { status: 'error', reason: 'Exited before initialize response' });
      });
      child.stdin.on('error', () => finish({ status: 'error', reason: 'Agent closed stdin' }));
      let pending = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        if (outcome) return;
        pending += chunk;
        if (pending.length > 1024 * 1024)
          return finish({ status: 'error', reason: 'Oversized reply' });
        const lines = pending.split('\n');
        pending = lines.pop()!;
        for (const line of lines) {
          let reply;
          try {
            reply = JSON.parse(line);
          } catch {
            continue;
          }
          if (reply?.jsonrpc !== '2.0' || reply.id !== 1 || reply.method) continue;
          if (reply.error) return finish({ status: 'error', reason: 'Agent rejected initialize' });
          const result = reply.result;
          if (result?.protocolVersion !== 1)
            return finish({ status: 'unsupported', reason: 'Expected ACP v1' });
          const caps = result.agentCapabilities;
          if (!caps || typeof caps !== 'object' || Array.isArray(caps)) {
            return finish({ status: 'error', reason: 'Missing agent capabilities' });
          }
          return finish({
            status: 'compatible',
            protocolVersion: 1,
            capabilities: Object.keys(caps).filter((key) => Boolean(caps[key])),
            authMethods: Array.isArray(result.authMethods) ? result.authMethods.length : undefined,
          });
        }
      });
      child.stdin.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: 1,
            clientInfo: { name: 'fe-kit', version: CLI_VERSION },
            clientCapabilities: {
              fs: { readTextFile: false, writeTextFile: false },
              terminal: false,
            },
          },
        }) + '\n',
      );
    });
  } finally {
    await fs.remove(home);
  }
}
