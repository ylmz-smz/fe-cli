import type { StackFramework } from '../core/detect-stack.js';

export interface SkillRecommendationContext {
  framework: StackFramework;
  appType?: string;
  vue2?: boolean;
  router?: string;
  stateManagement?: string;
  testing?: string[];
  requestFiles?: string[];
  uiLibraries?: string[];
}

export function skillRecommendations(context: SkillRecommendationContext) {
  const choices: { id: string; reason: string }[] = [];
  const add = (id: string, reason: string) => choices.push({ id, reason });
  const { framework, appType, vue2, router, stateManagement } = context;
  if (framework === 'unknown') return choices;

  if (appType === 'admin') add('implement-feature', 'Admin screens and data flows');
  else add('design-taste-frontend', 'Landing pages and visual redesigns');
  if (framework === 'react' || framework === 'next')
    add('frontend-patterns', framework + ' components');
  if (!vue2 && (framework === 'vue' || framework === 'nuxt')) {
    add('vue-best-practices', framework + ' components');
    if (framework === 'vue' && router === 'vue-router') add('vue-router-best-practices', router);
    if (framework === 'vue' && stateManagement === 'pinia')
      add('vue-pinia-best-practices', stateManagement);
  }
  if (appType !== 'admin' && context.requestFiles?.length && context.uiLibraries?.length) {
    add('implement-feature', context.uiLibraries[0] + ' + ' + context.requestFiles[0]);
  }
  if (context.testing?.includes('@playwright/test')) add('e2e-testing', '@playwright/test');
  return choices;
}

export function getRecommendedSkillIds(context: SkillRecommendationContext) {
  return skillRecommendations(context).map(({ id }) => id);
}

// A single explicit request can include other tasks as acceptance criteria.
export const workflows = [
  'review-diff',
  'verify-change',
  'design-to-code',
  'fix-bug',
  'implement-feature',
] as const;

export function suggestWorkflow(task: string) {
  if (
    /只(?:做)?(?:审查|评审)|不要改|不修改|只读|review only|read[ -]only/i.test(task) &&
    /审查|评审|review|风险|diff|检查.*改动/i.test(task)
  )
    return 'review-diff';
  if (
    /只(?:做|跑)?(?:验证|检查|测试|回归)|verify only|^(?:请|帮我|请帮我)?(?:验证|回归测试|verify\b|validate\b)/i.test(
      task.trim(),
    )
  )
    return 'verify-change';
  if (
    /审查|评审|code\s*review|review (?:this |the )?(?:pr|diff|changes)|检查.*(?:diff|变更风险)/i.test(
      task,
    )
  )
    return 'review-diff';
  if (/修复|修好|排查|解决.*(?:异常|报错|故障)|\b(?:fix|debug|regression bug)\b/i.test(task))
    return 'fix-bug';
  if (
    /(?:figma|截图|设计稿|原型|screenshot|mockup)/i.test(task) &&
    /还原|实现|复刻|切图|对齐|implement|recreate|match|build/i.test(task)
  )
    return 'design-to-code';
  if (/^(?:请|帮我|请帮我)?(?:解释|介绍|说明|分析一下|explain\b)/i.test(task.trim()))
    return undefined;
  if (/新增|添加|增加|实现|接入|开发|\b(?:add|implement|build)\b/i.test(task))
    return 'implement-feature';
  if (/验证|回归|跑.*(?:测试|检查|校验)|\b(?:verify|validate|run tests)\b/i.test(task))
    return 'verify-change';
  return undefined;
}
