import type { DevToolId } from '../constants/tools.js';
import type { Framework } from '../constants/frameworks.js';
import type { StackFramework } from '../core/detect-stack.js';
import type { Router, StateManagement } from '../types/project-profile.js';

export interface SkillSelection {
  id: string;
  label: string;
  content: string;
  /** Absolute path to the original SKILL.md file (file-backed skills only). */
  sourcePath?: string;
}

export interface McpSelection {
  id: string;
  label: string;
  config: Record<string, unknown>;
  command: string;
  permissionLevel: 'network-read';
  requiredEnv: readonly string[];
  requiresNetwork: boolean;
  supportedTools: readonly DevToolId[];
}

export interface AdapterContext {
  aiOnly?: boolean;
  directories?: string[];
  routeFiles?: string[];
  vue2?: boolean;
  hasTypeScript?: boolean;
  projectRoot: string;
  framework: Framework | StackFramework;
  router?: Router;
  stateManagement?: StateManagement;
}

export interface ToolAdapter {
  readonly id: DevToolId;
  applySkills(ctx: AdapterContext, skills: SkillSelection[]): Promise<void>;
  applyMcp(ctx: AdapterContext, mcp: McpSelection[]): Promise<void>;
  applyRules(ctx: AdapterContext): Promise<void>;
}
