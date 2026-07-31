<script setup lang="ts">
const moduleGuides = [
  {
    path: 'src/features/',
    title: '业务功能',
    description:
      '围绕业务域组织页面、局部组件、请求和领域状态，让一次需求的上下文尽量留在同一目录。',
    primary: true,
  },
  {
    path: 'src/components/',
    title: '共享组件',
    description: '只放跨业务复用的展示组件。不要在这里请求业务接口，也不要读取具体领域状态。',
    primary: false,
  },
  {
    path: 'src/composables/',
    title: '组合式逻辑',
    description: '沉淀跨组件复用的响应式逻辑。单个页面专用的状态和副作用仍留在页面内部。',
    primary: false,
  },
  {
    path: 'src/router/ + src/stores/',
    title: '项目基础设施',
    description: '按选型维护路由和全局状态。不要把局部交互或业务组件塞进这些入口目录。',
    primary: false,
  },
  {
    path: 'tests/',
    title: '验证行为',
    description: '覆盖关键业务流程和公共能力，测试名称与被测模块保持对应，优先验证用户可见行为。',
    primary: false,
  },
] as const;

const workflow = [
  ['从业务域开始', 'src/features/<domain>/'],
  ['抽取响应式逻辑', 'src/composables/'],
  ['必要时上提状态', 'src/stores/'],
  ['完成后统一验证', 'pnpm run verify'],
] as const;

const checks = [
  ['边界清楚', '业务代码没有流入共享层'],
  ['类型完整', '没有用 any 绕过真实问题'],
  ['行为可验', '关键流程有测试或可复现步骤'],
  ['变更聚焦', '没有顺手改动无关文件'],
] as const;
</script>

<template>
  <div class="starter-guide">
    <header class="guide-topbar">
      <div class="guide-topbar__inner">
        <a class="guide-brand" href="#top">fe-kit</a>
        <nav class="guide-nav" aria-label="开发指南">
          <a href="#modules">模块边界</a>
          <a href="#quality">交付检查</a>
        </nav>
      </div>
    </header>

    <main class="guide-main">
      <section id="top" class="guide-hero" aria-labelledby="guide-title">
        <div class="guide-hero__copy">
          <p class="guide-kicker">项目工程手册</p>
          <h1 id="guide-title">fe-kit 项目<span class="guide-title__nowrap">开发指南</span></h1>
          <p class="guide-lede">
            先确认代码归属，再开始实现。页面、业务、共享能力和验证各有清晰边界。
          </p>
        </div>

        <ol class="guide-flow" aria-label="推荐开发路径">
          <li v-for="[title, path] in workflow" :key="title">
            <strong>{{ title }}</strong>
            <code>{{ path }}</code>
          </li>
        </ol>
      </section>

      <section id="modules" class="guide-section" aria-labelledby="modules-title">
        <div class="guide-section__header">
          <h2 id="modules-title">代码应该放在哪里</h2>
          <p>先按业务归类，再抽取真正稳定的共享能力。目录边界比文件数量更重要。</p>
        </div>

        <div class="guide-modules">
          <article
            v-for="module in moduleGuides"
            :key="module.path"
            class="guide-module"
            :class="{ 'guide-module--primary': module.primary }"
          >
            <code class="guide-module__path">{{ module.path }}</code>
            <h3>{{ module.title }}</h3>
            <p>{{ module.description }}</p>
          </article>
        </div>
      </section>

      <section id="quality" class="guide-section" aria-labelledby="quality-title">
        <div class="guide-quality">
          <div class="guide-quality__intro">
            <h2 id="quality-title">提交前一次检查完</h2>
            <p>开发时运行最小相关检查，交付前再执行完整质量门禁。</p>
            <code class="guide-quality__command">pnpm run verify</code>
          </div>

          <ul class="guide-checks">
            <li v-for="[title, description] in checks" :key="title">
              <strong>{{ title }}</strong>
              <span>{{ description }}</span>
            </li>
          </ul>
        </div>
      </section>
    </main>

    <footer class="guide-footer">
      <p>完整工程契约见 <code>AGENTS.md</code></p>
      <p>项目事实与命令见 <code>README.md</code> 和 <code>docs/bootstrap/</code></p>
    </footer>
  </div>
</template>
