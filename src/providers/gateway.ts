import { z } from 'zod';
import { modelSchema, type Gateway } from './registry.js';

export function gatewayStatus(gateway: Gateway) {
  if (!gateway.apiKeyEnv) return 'configured';
  const value = process.env[gateway.apiKeyEnv];
  return value && /^[\x21-\x7e]+$/.test(value) ? 'configured' : 'missing-key';
}

export function requireKey(gateway: Gateway) {
  if (gatewayStatus(gateway) !== 'configured')
    throw new Error('Missing or invalid gateway credential. Set ' + gateway.apiKeyEnv + '.');
  return gateway.apiKeyEnv ? process.env[gateway.apiKeyEnv] : undefined;
}

async function request(gateway: Gateway, signal: AbortSignal, prompt?: string) {
  const key = requireKey(gateway);
  const chat = prompt !== undefined;
  let response: Response;
  try {
    response = await fetch(gateway.baseUrl + (chat ? '/chat/completions' : '/models'), {
      method: chat ? 'POST' : 'GET',
      signal,
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        ...(key ? { Authorization: 'Bearer ' + key } : {}),
        ...(chat ? { 'Content-Type': 'application/json' } : {}),
      },
      body: chat
        ? JSON.stringify({
            model: gateway.model,
            stream: false,
            messages: [{ role: 'user', content: prompt }],
          })
        : undefined,
    });
  } catch {
    signal.throwIfAborted();
    throw new Error('Gateway connection failed. Check the endpoint, TLS and redirects.');
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    const hint = [401, 403].includes(response.status)
      ? 'Check credentials and model access.'
      : response.status === 429
        ? 'Rate or quota limit reached.'
        : response.status === 404
          ? 'Check the base URL and supported routes.'
          : 'Request failed.';
    throw new Error('Gateway HTTP ' + response.status + '. ' + hint);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2 * 1024 * 1024) throw new Error();
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    return JSON.parse(text) as unknown;
  } catch {
    signal.throwIfAborted();
    throw new Error('Invalid or oversized gateway JSON response (limit 2 MiB).');
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function listModels(gateway: Gateway) {
  const result = z
    .object({ data: z.array(z.object({ id: z.string() })) })
    .safeParse(await request(gateway, AbortSignal.timeout(10000)));
  if (!result.success) throw new Error('Invalid gateway model list.');
  const key = requireKey(gateway);
  return [
    ...new Set(
      result.data.data
        .map((m) => m.id)
        .filter((id) => modelSchema.safeParse(id).success && (!key || !id.includes(key))),
    ),
  ];
}

export async function askGateway(gateway: Gateway, prompt: string, signal: AbortSignal) {
  const result = z
    .object({
      choices: z
        .array(
          z.object({
            message: z.object({
              content: z.string(),
              tool_calls: z.array(z.never()).optional().nullable(),
            }),
            finish_reason: z.string().nullable().optional(),
          }),
        )
        .min(1),
    })
    .safeParse(await request(gateway, signal, prompt));
  if (!result.success) throw new Error('Expected a text response from /chat/completions.');
  const { message, finish_reason } = result.data.choices[0];
  if (finish_reason && finish_reason !== 'stop')
    throw new Error('Gateway returned an incomplete response.');
  if (!message.content.trim() || Buffer.byteLength(message.content) > 1024 * 1024)
    throw new Error('Empty or oversized gateway response (limit 1 MiB).');
  const key = requireKey(gateway);
  return key ? message.content.replaceAll(key, '[redacted]') : message.content;
}

// The local OpenCode 1.x adapter resolves the environment reference in its own process.
export function openCodeGateway(gateway: Gateway) {
  requireKey(gateway);
  const name = 'fekit-' + gateway.id;
  const model = name + '/' + gateway.model;
  const inherited = process.env.OPENCODE_CONFIG_CONTENT;
  let overrides: Record<string, unknown> = {};
  if (inherited) {
    try {
      overrides = z.record(z.string(), z.unknown()).parse(JSON.parse(inherited));
    } catch {
      throw new Error('Cannot safely merge OPENCODE_CONFIG_CONTENT. Expected a JSON object.');
    }
  }
  const config = {
    ...overrides,
    model,
    small_model: model,
    enabled_providers: [name],
    provider: {
      [name]: {
        npm: '@ai-sdk/openai-compatible',
        name,
        options: {
          baseURL: gateway.baseUrl,
          apiKey: gateway.apiKeyEnv ? '{env:' + gateway.apiKeyEnv + '}' : undefined,
        },
        models: { [gateway.model]: { name: gateway.model, tool_call: true } },
      },
    },
  };
  return { model, config: JSON.stringify(config) };
}
