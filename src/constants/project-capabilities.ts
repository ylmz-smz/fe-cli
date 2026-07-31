import { BUNDLERS_BY_FRAMEWORK, type Bundler } from './bundlers.js';
import type { Framework } from './frameworks.js';
import type { Router, StateManagement } from '../types/project-profile.js';

export interface FrameworkCapabilities {
  bundlers: readonly Bundler[];
  routers: readonly Router[];
  stateManagement: readonly StateManagement[];
}

export const PROJECT_CAPABILITIES: Record<Framework, FrameworkCapabilities> = {
  react: {
    bundlers: BUNDLERS_BY_FRAMEWORK.react,
    routers: ['react-router', 'none'],
    stateManagement: ['redux-toolkit', 'zustand', 'mobx', 'none'],
  },
  vue: {
    bundlers: BUNDLERS_BY_FRAMEWORK.vue,
    routers: ['vue-router', 'none'],
    stateManagement: ['pinia', 'vuex', 'none'],
  },
  next: {
    bundlers: BUNDLERS_BY_FRAMEWORK.next,
    routers: ['next-app-router'],
    stateManagement: ['redux-toolkit', 'zustand', 'none'],
  },
};
