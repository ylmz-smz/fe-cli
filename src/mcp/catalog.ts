import type { McpSelection } from '../adapters/types.js';
import type { DevToolId } from '../constants/tools.js';

export interface McpDefinition {
  id: string;
  label: string;
  description: string;
  permissionLevel: McpSelection['permissionLevel'];
  requiredEnv: readonly string[];
  requiresNetwork: boolean;
  supportedTools: readonly DevToolId[];
  config: Record<string, unknown>;
}

const SUPPORTED_MCP_TOOLS: readonly DevToolId[] = [
  'qoder',
  'cursor',
  'claude-code',
  'vscode',
  'codebuddy-cn',
  'trae',
];

const BUILTIN_MCP: McpDefinition[] = [
  {
    id: 'context7',
    label: 'Context7',
    description: 'Fetch up-to-date library documentation via Context7.',
    permissionLevel: 'network-read',
    requiredEnv: [],
    requiresNetwork: true,
    supportedTools: SUPPORTED_MCP_TOOLS,
    config: {
      command: 'npx',
      args: ['-y', '@upstash/context7-mcp@3.2.5'],
    },
  },
  {
    id: 'exa-search',
    label: 'Exa Search',
    description: 'Neural web search for real-time information.',
    permissionLevel: 'network-read',
    requiredEnv: ['EXA_API_KEY'],
    requiresNetwork: true,
    supportedTools: SUPPORTED_MCP_TOOLS,
    config: {
      command: 'npx',
      args: ['-y', 'exa-mcp-server@3.2.1'],
    },
  },
];

export function getMcpCatalog(): McpDefinition[] {
  return BUILTIN_MCP;
}

export function getMcpById(id: string): McpSelection | undefined {
  const def = BUILTIN_MCP.find((m) => m.id === id);
  if (!def) return undefined;
  return {
    id: def.id,
    label: def.label,
    config: def.config,
    command: String(def.config.command),
    permissionLevel: def.permissionLevel,
    requiredEnv: def.requiredEnv,
    requiresNetwork: def.requiresNetwork,
    supportedTools: def.supportedTools,
  };
}
