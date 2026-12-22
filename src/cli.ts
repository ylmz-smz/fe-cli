import { registerRun } from './commands/run.js';
import { registerProviders } from './commands/providers.js';
import { analyzeCommand, doctorCommand, contextCommand, skillsCommand } from './commands/ai.js';
import { Command } from 'commander';
import { CLI_NAME, CLI_VERSION } from './constants/index.js';
import { initCommand } from './commands/init.js';
import { enhanceCommand } from './commands/enhance.js';
import { logger } from './utils/logger.js';

const program = new Command();

function parseCsvOption(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

program
  .name(CLI_NAME)
  .description('Frontend project scaffold CLI - init, enhance, and manage your dev environment.')
  .version(CLI_VERSION);

program
  .command('init')
  .description('Initialize a new frontend project with Vue, React, or Next.js + TypeScript')
  .option('--project-name <name>', 'Project name')
  .option('--project-path <path>', 'Project path')
  .option('--framework <framework>', 'Framework (vue|react|next)')
  .option('--router <router>', 'Router (none|vue-router|react-router|next-app-router)')
  .option(
    '--state-management <stateManagement>',
    'State manager (none|pinia|vuex|redux-toolkit|zustand|mobx)',
  )
  .option('--bundler <bundler>', 'Build tool (vite|webpack|rspack|next)')
  .option('--lint-tools <tools>', 'Comma-separated lint tools', parseCsvOption)
  .option('--no-ai', 'Skip AI configuration and editor setup')
  .option('--acp', 'Discover local ACP agents and select a device default')
  .option('--provider <id>', 'Select a device ACP agent or registered gateway')
  .option('--dev-tools <tools>', 'Comma-separated dev tools', parseCsvOption)
  .option('--skills <ids>', 'Comma-separated skill IDs', parseCsvOption)
  .option('--mcp-servers <ids>', 'Comma-separated MCP server IDs', parseCsvOption)
  .option('--feature-domains <domains>', 'Comma-separated feature domains', parseCsvOption)
  .option('--app-type <type>', 'Application type (web-app|admin|portal)')
  .option('--preset <preset>', 'Engineering preset (minimal|standard|enterprise)')
  .option('--unit-testing <tool>', 'Unit testing (none|vitest)')
  .option('--e2e-testing <tool>', 'End-to-end testing (none|playwright)')
  .option('--yes', 'Skip prompts and use defaults for missing values')
  .option('--dry-run', 'Show the final plan without writing files')
  .option('--install [value]', 'Install dependencies after scaffolding (default: true)')
  .option('--package-manager <pm>', 'Package manager (pnpm|npm|yarn|bun)')
  .option('--git-init [value]', 'Initialize git repository (default: false)')
  .option('--git-commit [value]', 'Create initial commit (default: false)')
  .option('--git-message <message>', 'Initial commit message')
  .action(async (options) => {
    try {
      await initCommand(options);
    } catch (err) {
      reportError(err);
      process.exitCode = 1;
    }
  });

program
  .command('enhance')
  .description('Enhance an existing frontend project with dev tools, skills, MCP, and rules')
  .option('--no-ai', 'Skip AI configuration and editor setup')
  .option('--acp', 'Discover local ACP agents and select a device default')
  .option('--provider <id>', 'Select a device ACP agent or registered gateway')
  .option('--dev-tools <tools>', 'Comma-separated dev tools', parseCsvOption)
  .option('--ai-only', 'Only configure AI assets')
  .option('--dry-run', 'Preview without writing files')
  .option('--quality-tools <tools>', 'Comma-separated quality tools', parseCsvOption)
  .option('--skills <ids>', 'Comma-separated skill IDs', parseCsvOption)
  .option('--mcp-servers <ids>', 'Comma-separated MCP server IDs', parseCsvOption)
  .option('--yes', 'Skip prompts and use defaults for missing values')
  .action(async (options) => {
    try {
      await enhanceCommand(options);
    } catch (err) {
      reportError(err);
      process.exitCode = 1;
    }
  });

const ai = program.command('ai').description('Configure frontend AI tools, ACP agents and gateways');
ai.command('init').description('Add AI configuration without modifying dependencies or engineering tools')
  .option('--dev-tools <tools>', 'Comma-separated editor targets', parseCsvOption)
  .option('--skills <ids>', 'Comma-separated skill IDs', parseCsvOption)
  .option('--mcp-servers <ids>', 'Comma-separated MCP server IDs', parseCsvOption)
  .option('--acp', 'Discover local ACP agents and select a device default')
  .option('--provider <id>', 'Select a device ACP agent or registered gateway')
  .option('--yes', 'Skip project prompts')
  .option('--dry-run', 'Preview without writes or ACP handshakes')
  .action(options => enhanceCommand({ ...options, aiOnly: true }));
ai.command('analyze').description('Show detected project conventions')
  .option('--json', 'Print JSON').action(analyzeCommand);
ai.command('doctor').description('Check managed AI assets and the default provider')
  .option('--json', 'Print JSON').action(doctorCommand);
ai.command('context').description('Print the current frontend project map')
  .option('--write', 'Create or refresh .fe-kit/context.md unless manually edited')
  .action(contextCommand);
ai.command('skills').description('List built-in Skills and project recommendations')
  .option('--task <description>', 'Suggest one workflow for a frontend task')
  .option('--json', 'Print JSON').action(skillsCommand);
registerRun(ai);
registerProviders(ai);

program.parseAsync().catch(error => {
  reportError(error);
  process.exitCode = 1;
});

function reportError(error: unknown): void {
  if (process.env.DEBUG) {
    console.error(error);
    return;
  }
  logger.error(error instanceof Error ? error.message : String(error));
}
