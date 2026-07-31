import type { Bundler } from '../constants/bundlers.js';
import type { DevToolId } from '../constants/tools.js';
import type { Framework } from '../constants/frameworks.js';

export type Router = 'none' | 'react-router' | 'vue-router' | 'next-app-router';

export type StateManagement = 'none' | 'pinia' | 'vuex' | 'redux-toolkit' | 'zustand' | 'mobx';

export type Preset = 'minimal' | 'standard' | 'enterprise';
export type AppType = 'web-app' | 'admin' | 'portal';
export type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';

export interface ProjectProfile {
  schemaVersion: 2;
  projectName: string;
  framework: Framework;
  bundler: Bundler;
  router: Router;
  stateManagement: StateManagement;
  preset: Preset;
  appType: AppType;
  packageManager: PackageManager;
  nodeTarget: string;
  testing: {
    unit: 'none' | 'vitest';
    e2e: 'none' | 'playwright';
  };
  quality: {
    eslint: boolean;
    stylelint: boolean;
    prettier: boolean;
    editorconfig: boolean;
    commitlint: boolean;
  };
  ai: {
    devTools: DevToolId[];
    skills: string[];
    mcpServers: string[];
  };
  featureDomains: string[];
}
