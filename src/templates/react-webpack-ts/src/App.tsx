import React from 'react';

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
  },
  {
    path: 'src/router/',
    title: '路由入口',
    description: '启用路由时，在这里维护路由表、懒加载和访问控制，避免在页面里散落跳转规则。',
  },
  {
    path: 'src/stores/',
    title: '全局状态',
    description: '启用状态库时，只存跨页面共享的数据。表单、弹窗和临时交互继续留在组件内。',
  },
  {
    path: 'tests/',
    title: '验证行为',
    description: '覆盖关键业务流程和公共能力，测试名称与被测模块保持对应，优先验证用户可见行为。',
  },
];

const workflow = [
  ['从业务域开始', 'src/features/<domain>/'],
  ['抽取稳定复用', 'src/components/'],
  ['必要时上提状态', 'src/stores/'],
  ['完成后统一验证', 'pnpm run verify'],
];

const checks = [
  ['边界清楚', '业务代码没有流入共享层'],
  ['类型完整', '没有用 any 绕过真实问题'],
  ['行为可验', '关键流程有测试或可复现步骤'],
  ['变更聚焦', '没有顺手改动无关文件'],
];

function App() {
  return (
    <div className="starter-guide">
      <header className="guide-topbar">
        <div className="guide-topbar__inner">
          <a className="guide-brand" href="#top">
            fe-kit
          </a>
          <nav className="guide-nav" aria-label="开发指南">
            <a href="#modules">模块边界</a>
            <a href="#quality">交付检查</a>
          </nav>
        </div>
      </header>

      <main className="guide-main">
        <section className="guide-hero" id="top" aria-labelledby="guide-title">
          <div className="guide-hero__copy">
            <p className="guide-kicker">项目工程手册</p>
            <h1 id="guide-title">
              fe-kit 项目<span className="guide-title__nowrap">开发指南</span>
            </h1>
            <p className="guide-lede">
              先确认代码归属，再开始实现。页面、业务、共享能力和验证各有清晰边界。
            </p>
          </div>

          <ol className="guide-flow" aria-label="推荐开发路径">
            {workflow.map(([title, path]) => (
              <li key={title}>
                <strong>{title}</strong>
                <code>{path}</code>
              </li>
            ))}
          </ol>
        </section>

        <section className="guide-section" id="modules" aria-labelledby="modules-title">
          <div className="guide-section__header">
            <h2 id="modules-title">代码应该放在哪里</h2>
            <p>先按业务归类，再抽取真正稳定的共享能力。目录边界比文件数量更重要。</p>
          </div>

          <div className="guide-modules">
            {moduleGuides.map((module) => (
              <article
                className={`guide-module${module.primary ? ' guide-module--primary' : ''}`}
                key={module.path}
              >
                <code className="guide-module__path">{module.path}</code>
                <h3>{module.title}</h3>
                <p>{module.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="guide-section" id="quality" aria-labelledby="quality-title">
          <div className="guide-quality">
            <div className="guide-quality__intro">
              <h2 id="quality-title">提交前一次检查完</h2>
              <p>开发时运行最小相关检查，交付前再执行完整质量门禁。</p>
              <code className="guide-quality__command">pnpm run verify</code>
            </div>

            <ul className="guide-checks">
              {checks.map(([title, description]) => (
                <li key={title}>
                  <strong>{title}</strong>
                  <span>{description}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="guide-footer">
        <p>
          完整工程契约见 <code>AGENTS.md</code>
        </p>
        <p>
          项目事实与命令见 <code>README.md</code> 和 <code>docs/bootstrap/</code>
        </p>
      </footer>
    </div>
  );
}

export default App;
