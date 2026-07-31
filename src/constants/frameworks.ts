import { PROJECT_CAPABILITIES } from './project-capabilities.js';

export const FRAMEWORKS = ['vue', 'react', 'next'] as const;
export type Framework = (typeof FRAMEWORKS)[number];

export const ROUTERS: Record<Framework, string> = {
  vue: 'vue-router',
  react: 'react-router',
  next: 'next-app-router',
};

export const STATE_MANAGERS: Record<Framework, readonly string[]> = {
  vue: PROJECT_CAPABILITIES.vue.stateManagement,
  react: PROJECT_CAPABILITIES.react.stateManagement,
  next: PROJECT_CAPABILITIES.next.stateManagement,
};
