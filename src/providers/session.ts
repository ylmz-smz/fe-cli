import { spawn, type ChildProcess } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { Readable, Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import type {
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionUpdate,
} from '@agentclientprotocol/sdk';
import { CLI_VERSION } from '../constants/meta.js';

export const detached = process.platform !== 'win32';

export async function stopProcess(child: ChildProcess) {
  if (!child.pid) return;
  function signal(name: NodeJS.Signals) {
    try {
      if (detached) process.kill(-child.pid!, name);
      else child.kill(name);
    } catch {
      /* Already exited. */
    }
  }
  const exited = new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode) resolve();
    else child.once('exit', () => resolve());
  });
  signal('SIGTERM');
  await Promise.race([exited, delay(500, undefined, { ref: false })]);
  if (detached || (child.exitCode === null && !child.signalCode)) signal('SIGKILL');
}

interface SessionOptions {
  file: string;
  gateway?: { config: string; model: string };
  args: string[];
  root: string;
  prompt: string;
  signal: AbortSignal;
  update: (update: SessionUpdate) => void;
  approve?: (request: RequestPermissionRequest, signal: AbortSignal) => Promise<boolean>;
}

export async function runSession(options: SessionOptions) {
  const { client, ndJsonStream, RequestError } = await import('@agentclientprotocol/sdk');
  // Match the physical cwd reported by the child, including macOS /var -> /private/var.
  const root = realpathSync(options.root);
  const { signal } = options;
  signal.throwIfAborted();
  let sessionId: string | undefined;
  let requesting = false;
  let denied = 0;
  let stage = 'initialize';
  const mismatch = new Error(
    'OpenCode did not confirm the requested gateway model. Task withheld.',
  );
  const pending = new AbortController();
  const app = client({ name: 'fe-kit' })
    .onNotification('session/update', ({ params }) => {
      if (sessionId && params.sessionId === sessionId && !signal.aborted && !pending.signal.aborted)
        options.update(params.update);
    })
    .onRequest(
      'session/request_permission',
      async ({ params }): Promise<RequestPermissionResponse> => {
        const cancelled = { outcome: { outcome: 'cancelled' } } as const;
        if (!sessionId || params.sessionId !== sessionId || signal.aborted) return cancelled;
        if (new Set(params.options.map((o) => o.optionId)).size !== params.options.length) {
          denied++;
          return cancelled;
        }
        const allow = params.options.find((o) => o.kind === 'allow_once');
        const reject = params.options.find((o) => o.kind === 'reject_once');
        let approved = false;
        // Never open two terminal questions concurrently or grant a persistent permission.
        if (allow && options.approve && !requesting) {
          requesting = true;
          try {
            approved = await options.approve(params, pending.signal);
          } catch {
            approved = false;
          } finally {
            requesting = false;
          }
        }
        if (signal.aborted || pending.signal.aborted) return cancelled;
        if (!approved) denied++;
        const choice = approved ? allow : reject;
        return choice ? { outcome: { outcome: 'selected', optionId: choice.optionId } } : cancelled;
      },
    );
  const child = spawn(options.file, options.args, {
    cwd: root,
    env: options.gateway
      ? {
          ...process.env,
          OPENCODE_CONFIG_CONTENT: options.gateway.config,
          OPENCODE_DISABLE_MODELS_FETCH: 'true',
        }
      : undefined,
    detached,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const stream = ndJsonStream(
    Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
    Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
    { maxMessageBytes: 8 * 1024 * 1024 },
  );
  const connection = app.connect(stream);
  const { agent } = connection;
  const close = (error: Error) => connection.close(error);
  child.once('error', close);
  child.stdin.on('error', close);
  let killTimer: NodeJS.Timeout | undefined;
  function cancel() {
    pending.abort();
    if (!sessionId) return connection.close(signal.reason);
    void agent.notify('session/cancel', { sessionId }).catch(() => {});
    killTimer = setTimeout(() => connection.close(signal.reason), 500);
  }
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const init = await agent.request('initialize', {
      protocolVersion: 1,
      clientInfo: { name: 'fe-kit', version: CLI_VERSION },
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    });
    if (init.protocolVersion !== 1 || !init.agentCapabilities)
      throw new Error('Expected ACP v1 capabilities.');
    stage = 'session/new';
    const session = await agent.request('session/new', { cwd: root, mcpServers: [] });
    if (!session.sessionId) throw new Error('Missing session ID.');
    if (options.gateway) {
      const meta = session._meta?.opencode;
      const active =
        meta && typeof meta === 'object' && 'modelId' in meta
          ? meta.modelId
          : session.configOptions?.find((o) => o.category === 'model')?.currentValue;
      if (active !== options.gateway.model) throw mismatch;
    }
    sessionId = session.sessionId;
    stage = 'session/prompt';
    const response = await agent.request('session/prompt', {
      sessionId,
      prompt: [{ type: 'text', text: options.prompt }],
    });
    signal.throwIfAborted();
    return { sessionId, stopReason: response.stopReason, denied };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof RequestError && error.code === -32000)
      throw new Error('Authentication required. Sign in using the provider CLI, then retry.');
    if (error === mismatch) throw mismatch;
    if (options.gateway)
      throw new Error(
        'OpenCode gateway ' + stage + ' failed. Check the adapter, model and credentials.',
      );
    const detail = error instanceof Error ? error.message.slice(0, 400) : 'Connection failed';
    throw new Error('ACP ' + stage + ' failed: ' + detail);
  } finally {
    clearTimeout(killTimer);
    signal.removeEventListener('abort', cancel);
    pending.abort();
    connection.close();
    await stopProcess(child);
  }
}
