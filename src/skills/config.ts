import type { StackFramework } from '../core/detect-stack.js';

export const EXCLUDED_SKILL_DIRS = [
  'eval-harness',
  'frontend-design',
  'ui-ux-pro-max',
  'using-superpowers',
  'verification-loop',
] as const;

export interface SkillRecommendationContext {
  framework: StackFramework;
  router?: string;
  stateManagement?: string;
}

export function getRecommendedSkillIds(context: SkillRecommendationContext): string[] {
  const ids: string[] = [];

  if (context.framework !== 'unknown') {
    ids.push('design-taste-frontend');
  }

  if (context.framework === 'react' || context.framework === 'next') {
    ids.push('frontend-patterns');
  }

  if (context.framework === 'vue' || context.framework === 'nuxt') {
    ids.push('vue-best-practices');
  }

  if (context.framework === 'vue' && context.router === 'vue-router') {
    ids.push('vue-router-best-practices');
  }

  if (context.framework === 'vue' && context.stateManagement === 'pinia') {
    ids.push('vue-pinia-best-practices');
  }

  return ids;
}
