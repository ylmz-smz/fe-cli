import { randomUUID } from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { z } from 'zod';
import { readJsonSafe } from '../utils/fs.js';

export interface Provider {
  id: string;
  name: string;
  commands: string[];
  args?: string[];
}

export const providers: Provider[] = [
  { id: 'qoder', name: 'Qoder', commands: ['qoder'], args: ['--acp'] },
  { id: 'gemini', name: 'Gemini CLI', commands: ['gemini'], args: ['--acp'] },
  { id: 'opencode', name: 'OpenCode', commands: ['opencode'], args: ['acp'] },
  { id: 'copilot', name: 'GitHub Copilot', commands: ['copilot'], args: ['--acp'] },
  { id: 'codebuddy', name: 'CodeBuddy', commands: ['codebuddy'], args: ['--acp'] },
  { id: 'cursor', name: 'Cursor Agent', commands: ['cursor-agent', 'agent'], args: ['acp'] },
  {
    id: 'claude-acp',
    name: 'Claude ACP adapter',
    commands: ['claude-agent-acp', 'claude-code-acp'],
    args: [],
  },
  { id: 'codex-acp', name: 'Codex ACP adapter', commands: ['codex-acp'], args: [] },
  ...['claude', 'codex', 'pi', 'hermes'].map((id) => ({ id, name: id, commands: [id] })),
];

const idSchema = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
export const modelSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:/@+-]{0,199}$/);

function validEndpoint(value: string) {
  try {
    const url = new URL(value);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    return (
      /^https?:\/\//.test(value) &&
      !/[\s\\?#{}\p{Cc}\p{Cf}]/u.test(value) &&
      !url.username &&
      !url.password &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && local)) &&
      !/\/(chat\/completions|models|responses)\/?$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}

const gatewaySchema = z.strictObject({
  id: idSchema,
  type: z.literal('gateway'),
  baseUrl: z
    .string()
    .max(2048)
    .refine(validEndpoint)
    .transform((value) => value.replace(/\/+$/, '')),
  model: modelSchema,
  apiKeyEnv: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/)
    .nullable(),
});

const customSchema = z.discriminatedUnion('type', [
  gatewaySchema,
  z.strictObject({
    id: idSchema,
    type: z.literal('acp'),
    command: z
      .string()
      .min(1)
      .max(1024)
      .refine(
        (value) =>
          !/[\p{Cc}\p{Cf}]/u.test(value) &&
          (path.isAbsolute(value) || /^[\w][\w.+-]*$/.test(value)),
      ),
    args: z
      .array(
        z
          .string()
          .min(1)
          .max(256)
          .regex(/^[\w./=+:@-]+$/)
          .refine(
            (value) => !/(api[-_]?key|password|secret|token|authorization|^sk-)/i.test(value),
          ),
      )
      .max(32),
  }),
]);
export type Gateway = z.infer<typeof gatewaySchema>;

const schema = z.looseObject({
  defaultProvider: idSchema.optional(),
  providers: z.array(customSchema).max(64).optional(),
});

function reserved(id: string) {
  return id === 'none' || providers.some((p) => p.id === id);
}

function configFile() {
  const dir = path.join(os.homedir(), '.fe-kit');
  const file = path.join(dir, 'providers.json');
  const parent = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (parent && !parent.isDirectory()) throw new Error('Unsafe provider configuration directory.');
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024))
    throw new Error('Unsafe provider configuration file.');
  return file;
}

export async function readConfig() {
  const file = configFile();
  const raw = await readJsonSafe<unknown>(file);
  const parsed = schema.safeParse(raw === undefined ? {} : raw);
  const ids = parsed.data?.providers?.map((p) => p.id) ?? [];
  if (!parsed.success || ids.some(reserved) || new Set(ids).size !== ids.length)
    throw new Error('Invalid provider configuration: ' + file);
  return parsed.data;
}

async function writeConfig(config: z.infer<typeof schema>) {
  const file = configFile();
  await fs.ensureDir(path.dirname(file), { mode: 0o700 });
  const data = JSON.stringify(config, null, 2) + '\n';
  if (Buffer.byteLength(data) > 1024 * 1024)
    throw new Error('Provider configuration exceeds 1 MiB.');
  const tmp = file + '.' + randomUUID() + '.tmp';
  await fs.writeFile(tmp, data, { flag: 'wx', mode: 0o600 });
  try {
    await fs.rename(tmp, file);
  } finally {
    await fs.remove(tmp);
  }
}

export async function getDefaultProvider() {
  return (await readConfig()).defaultProvider;
}

export async function saveDefaultProvider(id: string | undefined) {
  await writeConfig({ ...(await readConfig()), defaultProvider: id });
}

export async function addProvider(input: unknown, dryRun = false) {
  const result = customSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      'Invalid provider settings (' +
        [...new Set(result.error.issues.map((i) => i.path[0] ?? 'options'))].join(', ') +
        '). Check the ID, command, arguments or HTTPS base URL, model and key environment variable.',
    );
  const provider = result.data;
  const config = await readConfig();
  const entries = config.providers ?? [];
  if (reserved(provider.id) || entries.some((p) => p.id === provider.id))
    throw new Error('Provider ID already registered or reserved.');
  if (entries.length >= 64) throw new Error('Maximum of 64 custom providers.');
  if (!dryRun) await writeConfig({ ...config, providers: [...entries, provider] });
  return provider.id;
}

export async function removeProvider(id: string, dryRun = false) {
  const config = await readConfig();
  if (!config.providers?.some((p) => p.id === id))
    throw new Error('Only registered custom providers can be removed.');
  const cleared = config.defaultProvider === id;
  if (!dryRun) {
    if (cleared) delete config.defaultProvider;
    config.providers = config.providers.filter((p) => p.id !== id);
    if (!config.providers.length) delete config.providers;
    await writeConfig(config);
  }
  return cleared;
}
