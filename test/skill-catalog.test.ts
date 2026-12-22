import { suggestWorkflow, workflows } from '../src/skills/config.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getRecommendedSkillCatalog, getSkillCatalog } from '../src/skills/catalog.js';

function recommendedIds(context: Parameters<typeof getRecommendedSkillCatalog>[0]): string[] {
  return getRecommendedSkillCatalog(context).map((skill) => skill.id);
}

test('skill catalog excludes redundant non-project skills', () => {
  const ids = new Set(getSkillCatalog().map((skill) => skill.id));

  assert.equal(ids.has('eval-harness'), false);
  assert.equal(ids.has('ui-ux-pro-max'), false);
  assert.equal(ids.has('using-superpowers'), false);
  assert.equal(ids.has('verification-loop'), false);
});

test('React and Next receive only their recommended skills', () => {
  assert.deepEqual(recommendedIds({ framework: 'react' }), [
    'design-taste-frontend',
    'frontend-patterns',
  ]);
  assert.deepEqual(recommendedIds({ framework: 'next' }), [
    'design-taste-frontend',
    'frontend-patterns',
  ]);
});

test('Vue recommendations follow router and state management choices', () => {
  assert.deepEqual(
    recommendedIds({
      framework: 'vue',
      router: 'vue-router',
      stateManagement: 'pinia',
    }),
    [
      'design-taste-frontend',
      'vue-best-practices',
      'vue-router-best-practices',
      'vue-pinia-best-practices',
    ],
  );

  assert.deepEqual(
    recommendedIds({
      framework: 'vue',
      router: 'vue-router',
      stateManagement: 'vuex',
    }),
    ['design-taste-frontend', 'vue-best-practices', 'vue-router-best-practices'],
  );
});

test('unknown stacks do not receive unrelated skills', () => {
  assert.deepEqual(recommendedIds({ framework: 'unknown' }), []);
});
test('five workflow skills have distinct task matches and leave unrelated requests unassigned', () => {
  const cases: Record<(typeof workflows)[number], string[]> = {
    'implement-feature': ['新增分页表格', '接入用户编辑接口并验证', 'Add a date picker'],
    'fix-bug': [
      '修复登录失败并补回归',
      '排查弹窗关闭后重复请求',
      'Fix a stale response after filtering',
    ],
    'verify-change': [
      '验证修复是否生效',
      '只验证修复结果',
      '跑一下现有测试',
      'Verify the checkout flow',
    ],
    'review-diff': ['只审查这个修复的 diff', '评审新增菜单的变更风险', 'Review this PR'],
    'design-to-code': ['按设计稿实现首页', '根据截图还原弹窗', 'Build the Figma mockup'],
  };
  const catalog = getSkillCatalog();
  for (const id of workflows) {
    const skill = catalog.find((item) => item.id === id);
    assert.equal(skill?.version, '1.0.0');
    assert.ok(skill?.description && skill.content);
    for (const [expected, tasks] of Object.entries(cases)) {
      for (const task of tasks) assert.equal(suggestWorkflow(task) === id, expected === id, task);
    }
  }
  for (const text of ['解释一下当前路由的实现', '看一下这张截图的颜色', 'List files'])
    assert.equal(suggestWorkflow(text), undefined);
});

test('admin and Playwright recommendations use actual capabilities', () => {
  assert.deepEqual(
    recommendedIds({ framework: 'react', appType: 'admin', testing: ['@playwright/test'] }),
    ['implement-feature', 'frontend-patterns', 'e2e-testing'],
  );
  assert.deepEqual(
    recommendedIds({ framework: 'vue', vue2: true, appType: 'admin', router: 'vue-router' }),
    ['implement-feature'],
  );
});
