import { addProvider, removeProvider } from '../providers/registry.js';
import { listModels } from '../providers/gateway.js';
import prompts from 'prompts';
import type { Command } from 'commander';
import { discover, getDefaultProvider, saveDefaultProvider } from '../providers/discovery.js';

interface Options {
  json?: boolean;
  probe?: boolean;
}

async function scan(options: Options, id?: string) {
  const rows = await discover(options.probe, id);
  const preferred = await getDefaultProvider();
  if (options.json) {
    console.log(JSON.stringify({ defaultProvider: preferred ?? null, providers: rows }, null, 2));
  } else {
    console.table(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        default: row.id === preferred ? '*' : '',
        mode: row.type,
        source: row.source,
        status: row.status,
        target: row.type === 'gateway' ? row.baseUrl + ' · ' + row.model : (row.file ?? '-'),
        detail: 'reason' in row ? row.reason : '',
      })),
    );
    console.log(
      'Compatible = ACP v1 handshake. Listed = gateway model found. Neither tests inference.',
    );
  }
  if (id && !['compatible', 'listed'].includes(rows[0].status)) process.exitCode = 1;
}

export async function planProvider(
  options: { acp?: boolean; provider?: string; yes?: boolean; dryRun?: boolean },
  enabled: boolean,
) {
  if (!options.acp && !options.provider) {
    if (!enabled || options.yes || options.dryRun || !process.stdin.isTTY) return;
    const answer = await prompts({
      type: 'confirm',
      name: 'select',
      initial: false,
      message: 'Discover agents and registered gateways and select a device default?',
    });
    if (answer.select === undefined) return null;
    if (!answer.select) return;
  }
  if (!enabled)
    throw new Error('Select an editor to enable AI, or use fe-kit ai providers use separately.');
  if (!options.provider && options.yes && !options.dryRun)
    throw new Error('Use --provider <id> with --acp --yes.');
  if (options.dryRun) {
    if (options.provider) await selectProvider(options.provider, true);
    console.log('Provider selection (preview): ' + (options.provider ?? 'interactive'));
    return;
  }
  return (await selectProvider(options.provider)) ?? null;
}

export async function pickProvider(id?: string, message = 'Select a provider to save') {
  const candidates = (await discover(false, id)).filter(
    (row) => row.type === 'gateway' || (row.file && row.args),
  );
  if (!candidates.length)
    throw new Error('No matching ACP agent or gateway. Run fe-kit ai providers scan.');
  if (!id) {
    const current = await getDefaultProvider();
    const answer = await prompts({
      type: 'select',
      name: 'provider',
      message,
      initial: Math.max(
        0,
        candidates.findIndex((row) => row.id === current),
      ),
      choices: candidates.map((row) => ({
        title: row.name,
        description:
          row.type === 'gateway' ? row.model + ' · ' + row.baseUrl + ' · ' + row.status : row.file!,
        value: row.id,
      })),
    });
    id = answer.provider;
    if (!id) return;
  }
  return id;
}

async function selectProvider(requested?: string, dryRun = false) {
  const id = await pickProvider(requested);
  if (!id) return;
  if (dryRun) return id;
  const [entry] = await discover(false, id);
  if (entry.type === 'gateway') {
    if (entry.status !== 'configured')
      throw new Error('Set the gateway credential: ' + entry.apiKeyEnv);
    // Some chat-only endpoints omit /models. Selecting one never requires a network request.
    return id;
  }
  const [result] = await discover(true, id);
  if (result.status !== 'compatible') throw new Error('ACP handshake failed: ' + result.status);
  return id;
}

async function chooseProvider(id?: string, dryRun = false) {
  const selected = id === 'none' ? undefined : await selectProvider(id, dryRun);
  if (id !== 'none' && !selected) return;
  if (!dryRun) await saveDefaultProvider(selected);
  console.log(
    (dryRun ? 'Would set default provider: ' : 'Default provider: ') + (selected ?? 'none'),
  );
}

export function registerProviders(ai: Command) {
  const group = ai
    .command('providers')
    .description('Manage device ACP agents and OpenAI-compatible gateways');
  group
    .command('add <id>')
    .alias('register')
    .description('Register a device provider without starting it or sending credentials')
    .requiredOption('--type <type>', 'acp or gateway')
    .option('--command <command>', 'ACP executable name or absolute path')
    .option(
      '--arg <value>',
      'One non-sensitive ACP argument, repeatable',
      (value: string, args: string[]) => [...args, value],
      [],
    )
    .option('--base-url <url>', 'HTTPS API root including any version path, HTTP only on loopback')
    .option('--model <id>', 'Gateway model')
    .option('--api-key-env <name>', 'Environment variable holding the Bearer credential')
    .option('--no-auth', 'Explicitly register a gateway without credentials')
    .option('--dry-run', 'Validate without writing')
    .action(async (id, options) => {
      const { type, command, arg, baseUrl, model, apiKeyEnv, auth, dryRun } = options;
      if (type === 'gateway') {
        if (command !== undefined || arg.length || (auth === false) === (apiKeyEnv !== undefined))
          throw new Error(
            'Gateway requires exactly one of --api-key-env <name> or --no-auth and no ACP flags.',
          );
        await addProvider({ id, type, baseUrl, model, apiKeyEnv: apiKeyEnv ?? null }, dryRun);
      } else if (type === 'acp') {
        if ([baseUrl, model, apiKeyEnv].some((v) => v !== undefined) || auth === false)
          throw new Error('Use only --command and --arg with ACP.');
        await addProvider({ id, type, command, args: arg }, dryRun);
      } else throw new Error('Expected --type acp or gateway.');
      console.log(dryRun ? 'Would register' : 'Registered', type, id);
    });
  group
    .command('remove <id>')
    .alias('unregister')
    .description('Remove a custom provider and clear its default if selected')
    .option('--dry-run', 'Preview without writing')
    .action(async (id, options) => {
      const cleared = await removeProvider(id, options.dryRun);
      console.log(
        options.dryRun ? 'Would remove' : 'Removed',
        id,
        cleared ? '(also clears default)' : '',
      );
    });
  group
    .command('models <id>')
    .description('Query the registered gateway model directory')
    .option('--json', 'Print JSON')
    .action(async (id, options) => {
      try {
        const [gateway] = await discover(false, id);
        if (gateway.type !== 'gateway') throw new Error('Select a registered gateway.');
        const models = await listModels(gateway);
        if (options.json) console.log(JSON.stringify({ provider: id, models }));
        else for (const model of models) console.log(model);
      } catch (error) {
        if (!options.json) throw error;
        console.log(
          JSON.stringify({
            ok: false,
            error: error instanceof Error ? error.message : 'Model list unavailable.',
          }),
        );
        process.exitCode = 1;
      }
    });
  group
    .command('scan')
    .alias('list')
    .description('Find local commands and registered gateways offline')
    .option('--probe', 'Run known ACP commands and check initialize')
    .option('--json', 'Print JSON')
    .action((scanOptions) => scan(scanOptions));
  group
    .command('test <id>')
    .description('Check one ACP v1 handshake or query gateway /models')
    .option('--json', 'Print JSON')
    .action((id, options) => scan({ ...options, probe: true }, id));
  group
    .command('use [id]')
    .description(
      'Select a device default (ACP handshake or offline gateway check), or none to clear',
    )
    .option('--dry-run', 'Do not execute agents or write preferences')
    .action((id, options) => chooseProvider(id, options.dryRun));
}
