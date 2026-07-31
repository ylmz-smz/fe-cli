import type { Framework } from '../constants/frameworks.js';
import type { Bundler } from '../constants/bundlers.js';
import type { DevToolId } from '../constants/tools.js';
import type { LintTool, QualityTool } from '../constants/lint.js';
import type {
  AppType,
  PackageManager,
  Preset,
  ProjectProfile,
  Router,
  StateManagement,
} from './project-profile.js';

export interface InitAnswers {
  projectName: string;
  projectPath: string;
  framework: Framework;
  router: Router;
  stateManagement: StateManagement;
  bundler: Bundler;
  lintTools: LintTool[];
  devTools: DevToolId[];
  skills: string[];
  mcpServers: string[];
  featureDomains: string[];
  preset?: Preset;
  appType?: AppType;
  packageManager?: PackageManager;
  install?: boolean;
  gitInit?: boolean;
  gitCommit?: boolean;
  gitMessage?: string;
  nodeTarget?: string;
  testing?: ProjectProfile['testing'];
  quality?: ProjectProfile['quality'];
}

export interface EnhanceAnswers {
  devTools: DevToolId[];
  qualityTools: QualityTool[];
  skills: string[];
  mcpServers: string[];
}
