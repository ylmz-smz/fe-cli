import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRecommendedSkillCatalog,
  getSkillCatalog,
} from '../src/skills/catalog.js';

function recommendedIds(
  context: Parameters<typeof getRecommendedSkillCatalog>[0],
): string[] {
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
  assert.deepEqual(recommendedIds({
    framework: 'vue',
    router: 'vue-router',
    stateManagement: 'pinia',
  }), [
    'design-taste-frontend',
    'vue-best-practices',
    'vue-router-best-practices',
    'vue-pinia-best-practices',
  ]);

  assert.deepEqual(recommendedIds({
    framework: 'vue',
    router: 'vue-router',
    stateManagement: 'vuex',
  }), [
    'design-taste-frontend',
    'vue-best-practices',
    'vue-router-best-practices',
  ]);
});

test('unknown stacks do not receive unrelated skills', () => {
  assert.deepEqual(recommendedIds({ framework: 'unknown' }), []);
});
