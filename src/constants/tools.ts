export const DEV_TOOL_LABELS = {
  qoder: 'Qoder',
  cursor: 'Cursor',
  'claude-code': 'Claude Code',
  vscode: 'VS Code + Copilot',
  'codebuddy-cn': 'CodeBuddy CN',
  trae: 'Trae',
  idea: 'IntelliJ IDEA',
} as const;

export type DevToolId = keyof typeof DEV_TOOL_LABELS;

export const DEV_TOOLS = Object.keys(DEV_TOOL_LABELS) as DevToolId[];
export const DEFAULT_DEV_TOOL: DevToolId = 'qoder';
