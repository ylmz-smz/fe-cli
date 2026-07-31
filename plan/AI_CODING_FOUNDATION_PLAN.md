# fe-kit AI 编码基座开发计划

> 最后更新：2026-07-31

## 当前实施状态

| 里程碑 | 状态 | 说明 |
| ------ | ---- | ---- |
| M1：可信生成 | ✅ 已完成 | 阶段 8～10 已落地并通过仓库与生成项目验证 |
| M2：可推广体验 | ⏸ 等待数据 | 阶段 11 已完成；阶段 12 等待视觉与业务样本后继续 |
| M3：企业工作流 | 🔄 部分完成 | 阶段 14 已完成；阶段 15 发布准备完成；阶段 13 等待工作流数据 |

### M1 已完成内容

- `ProjectProfile`、框架能力矩阵、`none` 路由/状态和旧元数据内存迁移已落地。
- 模板、依赖、目录、README、`AGENTS.md`、Rules、Instructions、CI 和 `.fe-kit` 元数据由统一项目事实驱动。
- React、Vue、Next 规则按框架、路由和状态能力生成，不再跨框架污染。
- Standard 默认生成 Vitest、统一 `verify` 和基础 CI；Enterprise 已具备 Playwright 与 commitlint 生成能力。
- React、Vue、Next Standard 项目已完成真实依赖安装与 `pnpm verify`。

### M1 验证证据

- 脚手架仓库：`lint`、`typecheck`、44 项测试、`build` 全部通过。
- 生产检测 smoke：7 项全部通过。
- React Standard：`format:check → lint → typecheck → test → build` 全部通过。
- Vue Standard：`format:check → lint → typecheck → test → build` 全部通过。
- Next Standard：`format:check → lint → typecheck → test → build` 全部通过。
- `git diff --check` 通过。

### 已知非阻塞事项

- Next.js 15 在 `next build` 中仍会输出 ESLint 插件检测警告；生成项目已配置 Next ESLint 规则，独立 `pnpm lint` 和生产构建均通过。后续升级 Next.js 主版本时复核并移除该兼容警告。

### M2 当前进度

- 阶段 11 已完成：`init` 现在按项目、用途、Preset、技术栈、能力、AI 工具、高级设置和交付选项分阶段询问。
- 新增 `--app-type`、`--preset`、`--unit-testing`、`--e2e-testing` 与 `--dry-run`，显式参数优先于 Preset。
- 执行前统一展示项目、技术栈、主要依赖、AI 输出目标、安装和 Git 计划。
- 取消确认和 `--dry-run` 均不会创建项目；安装失败会返回已完成步骤、失败步骤与恢复命令。
- `install=false` 的完成摘要会先提示安装依赖，再提示启动项目。
- 纯交互、全参数、混合参数、取消、dry-run 和安装失败恢复测试均已覆盖；仓库 49 项测试、lint、typecheck、build 与 7 项检测 smoke 通过。

### 后续阶段实施调整（2026-07-31）

- 阶段 12 暂缓：等待真实项目视觉样本、常见业务状态和团队设计约束，避免凭空固化视觉基线。
- 阶段 13 暂缓：等待真实 AI 请求、失败案例、重复流程频率和团队工具分布，避免创建低价值或职责重叠的 Skills。
- 阶段 14 已完成：MCP 版本、权限、环境变量、网络与增量写入治理已落地。
- 阶段 15 发布准备已完成：清理、迁移文档、包内容与 tarball 运行验证均通过；公开 npm 发布等待人工授权。

### 阶段 14～15 验证证据

- 仓库 `lint`、`typecheck`、59 项测试、`build` 和 `git diff --check` 全部通过。
- MCP 仅保留 Context7 与 Exa Search，包版本固定；缺少环境变量、命令、工具支持或写权限时会在写入前失败。
- 重复执行 `enhance` 保留已有 Skill、Rule 和同名 MCP 配置；损坏 JSON 不会被覆盖。
- 实际 npm tarball 包含 280 个文件，大小 419,709 字节，并包含 CHANGELOG、操作手册和迁移说明。
- 从 tarball 执行 React Standard `init`、依赖安装、`verify`、重复 `enhance` 全部通过，MCP 配置哈希保持不变。
- v0.0.12 `.fe-kit/project.json` 项目可直接执行新版 `enhance`，原有 v1 数据结构保持兼容。
- npm 当前公开版本仍为 `0.0.12`；`0.0.13` 尚未执行公开发布。

## 1. 目标

把 fe-kit 从“模板与编辑器配置生成器”升级为“可验证、跨 AI 工具一致、适合企业团队复用的前端工程基座”。

最终生成的项目必须同时满足：

1. 工程事实只有一个来源，模板、依赖、目录、文档、规则和 CI 不再互相矛盾。
2. AI 首次进入仓库即可知道项目结构、允许的改动边界、验证命令和完成标准。
3. React、Vue、Next.js 使用各自真实约定，不生成其他框架的规则。
4. 默认生成结果可以安装、开发、测试、构建，并通过统一质量门禁。
5. Qoder 继续作为默认 AI 工具，同时保留现有多编辑器适配和历史配置。
6. `init` 与 `enhance` 保持增量、可解释、可恢复，不破坏已有用户配置。

## 2. 核心判断

当前最优先的工作不是新增更多框架、Skills 或 MCP，而是先修复“生成事实不一致”。

默认实施顺序为：

```text
统一项目模型
  → 修正规则与文档
  → 建立真实验证闭环
  → 优化 CLI 决策体验
  → 沉淀企业 AI 工作流
  → 精简与发布
```

不得跳过 P0 直接建设更多 AI 资产。错误上下文越多，AI 输出越不稳定。P0 已完成后，依赖真实样本的阶段可以暂缓，先实施不依赖这些数据的治理与发布准备任务。

## 3. 设计原则

### 3.1 单一事实来源

引入内部 `ProjectProfile`，由它统一驱动：

- 模板选择
- 依赖与版本
- 目录结构
- package scripts
- README
- `AGENTS.md`
- 工具专属 Rules / Instructions
- Skills 推荐
- CI
- `.fe-kit` 元数据

禁止生成器各自重新推断框架能力。

### 3.2 基础契约与工具适配分离

- `AGENTS.md`：跨 AI 工具共享的项目级基础契约。
- 工具专属 Rules：只表达该工具需要的格式和路径级差异。
- Skills：只承载可重复的多步骤工作流。
- MCP：只提供项目本身不具备的外部能力。

同一条工程规则不得在多个输出中维护不同副本。

### 3.3 真实能力优先

生成文档只能描述已经落地且被测试验证的能力。

例如：

- 没有路径别名就不能写“必须使用 `@/`”。
- 没有真实测试就不能写“测试基线已建立”。
- 没有配置路由就不能生成路由目录约束。
- Next.js 项目不能收到 React Router 规则。

### 3.4 向后兼容

- 保留 `init`、`enhance` 现有命令与参数名。
- 保留 Qoder 默认选择和 `.fe-kit` 中保存的工具选择。
- 继续读取现有 `.fe-kit/project.json`、`skills.json`、`mcp.json`、`tools.json`。
- 不覆盖用户已修改的 Rules、Skills 和 MCP 配置。
- 新元数据字段使用可选字段和版本化迁移。
- 默认行为变更必须通过版本说明和兼容模式落地。

## 4. 目标数据模型

第一版只覆盖当前真实需要，不引入插件系统或远程配置中心。

```ts
interface ProjectProfile {
  schemaVersion: 2;
  projectName: string;
  framework: 'react' | 'vue' | 'next';
  bundler: 'vite' | 'webpack' | 'rspack' | 'next';
  router: 'none' | 'react-router' | 'vue-router' | 'next-app-router';
  stateManagement: 'none' | 'pinia' | 'vuex' | 'redux-toolkit' | 'zustand' | 'mobx';
  preset: 'minimal' | 'standard' | 'enterprise';
  appType: 'web-app' | 'admin' | 'portal';
  packageManager: 'pnpm' | 'npm' | 'yarn' | 'bun';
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
```

`ProjectProfile` 只表示用户决策和项目事实，不包含文件路径拼接、模板内容或适配器状态。

## 5. Preset 定义

### Minimal

适合原型和小型项目：

- 框架 + TypeScript
- 路由默认 `none`（Next 固定 App Router）
- 状态管理默认 `none`
- ESLint、Prettier、EditorConfig
- `AGENTS.md`
- 单元测试可选
- 不默认启用 MCP

### Standard

适合普通业务项目：

- Minimal 全部能力
- Vitest
- `pnpm verify`
- 基础 CI
- 可选路由和状态管理
- 基础设计令牌和语义化应用壳
- 框架级 Instructions
- Qoder 推荐 Skills

### Enterprise

适合团队长期维护项目：

- Standard 全部能力
- Playwright
- commitlint
- 完整 CI 质量门禁
- 变更报告与恢复提示
- 企业级 AI 工作流 Skills
- MCP 版本与权限治理

Preset 只提供默认值，显式参数始终可以覆盖。

## 6. 分阶段实施

## P0：正确性与可信契约

### 阶段 8：建立 ProjectProfile（✅ 已完成）

**目标**

把现有分散的选择与推断收敛为一个标准对象。

**任务**

1. 新增 `ProjectProfile`、校验函数和框架能力矩阵。
2. 将 `InitAnswers` 转换为 `ProjectProfile`，现有生成器暂时通过适配层读取。
3. 增加 `none` 路由和 `none` 状态管理。
4. 为 Next、React、Vue 定义独立能力：
   - Next 固定 App Router，不生成 React Router 规则。
   - Vue 仅在选择 Pinia 时生成 Pinia 规则。
   - React 仅在选择具体状态方案时生成对应规则。
5. `.fe-kit/project.json` 增加 `schemaVersion` 和 preset 信息。
6. 读取旧元数据时转换为新模型，不改写用户文件。

**兼容要求**

- 已显式传入的 CLI 参数行为不变。
- 旧项目 `enhance` 不要求迁移后才能运行。
- 第一阶段不改变现有非交互默认值，先完成模型收敛。

**验收**

- 单元测试覆盖所有合法和非法框架组合。
- Next profile 中不可能出现 `react-router`。
- Vue profile 中不可能出现 React 状态方案。
- `none` 不会安装多余依赖或生成对应规则。
- 旧版 `.fe-kit` fixtures 能成功解析。

### 阶段 9：修复 AI 契约、文档与规则（✅ 已完成）

**目标**

确保 AI 读取到的内容和真实工程完全一致。

**任务**

1. 生成根目录 `AGENTS.md`，内容仅包含：
   - 技术栈和包管理器
   - 目录边界
   - 实际存在的验证命令
   - 最小改动与兼容要求
   - 框架真实约定
2. 修复 Copilot Instructions 模板：
   - 删除模板说明、外层代码围栏和落地建议。
   - 按框架输出 `.tsx`、`.vue` 或 App Router 约定。
3. 将 Rules 改为能力驱动：
   - common
   - react
   - react-router
   - vue
   - vue-router
   - pinia
   - next
   - 具体状态方案
4. Qoder 不再把所有规则无条件设为 `always_on`：
   - 项目基础约束由 `AGENTS.md` 承载。
   - 文件级规则使用匹配范围。
   - 工作流规则使用模型判断或 Skill。
5. README 和 bootstrap docs 从 `ProjectProfile` 渲染。
6. 修复 Next 根目录 `app/` 与通用 `src/` 骨架冲突。
7. 删除不真实的目录、路径别名和测试声明。

**验收**

- React、Vue、Next 各生成一份 golden fixture。
- 全量扫描生成内容，不允许残留模板占位符或模板说明。
- Next 输出不包含 `React Router`、`src/router/index.tsx`。
- Vue 输出不包含 `page.tsx`。
- README 中的目录全部真实存在。
- 文档中的命令全部可以执行。

### 阶段 10：建立真实验证闭环（✅ 已完成）

**目标**

让“项目可用”成为自动验证结果，而不是脚手架声明。

**任务**

1. 为生成项目统一增加：
   - `format`
   - `format:check`
   - `lint`
   - `typecheck`
   - `test`
   - `build`
   - `verify`
2. `verify` 固定执行：

   ```text
   format:check → lint → typecheck → test → build
   ```

3. 用真实测试替换 `assert(true)`：
   - React：渲染根组件并验证可访问名称。
   - Vue：挂载根组件并验证页面结构。
   - Next：验证页面组件和构建。
4. Standard 默认 Vitest，Enterprise 增加 Playwright。
5. 生成 CI，CI 只调用 `pnpm verify`。
6. 脚手架仓库 CI 增加自身 ESLint。
7. Node 目标与模板依赖保持一致：
   - 生成 `engines.node`。
   - CI 使用受支持的 Node LTS。
   - README 不再声明不兼容的 Node 18。
8. 模板 smoke 测试验证真实 production code，不复制实现逻辑。

**验收**

- 脚手架仓库 lint、typecheck、test、build 全部通过。
- React/Vue/Next Standard 项目均完成 install + verify。
- 生成项目 CI 与本地 `verify` 结果一致。
- 修改生产检测逻辑时，测试必须直接调用该逻辑。
- 测试失败时错误能定位到具体阶段。

## P1：用户体验与统一视觉基线

### 阶段 11：重构 init 交互（✅ 已完成）

**目标**

先询问项目意图，再展开技术细节。

**交互顺序**

1. 项目：名称、路径。
2. 用途：Web App、后台管理、门户。
3. Preset：Minimal、Standard、Enterprise。
4. 技术栈：框架、构建工具。
5. 可选能力：路由、状态、测试。
6. AI 工具：Qoder 默认，保留多选。
7. 高级设置：质量工具、Skills、MCP、feature domains。
8. 统一确认页。
9. 执行。
10. 完成或恢复摘要。

**任务**

1. 为每个 Preset 提供一行清晰说明。
2. 将 feature domains 移到高级设置。
3. 交互模式提供包管理器、安装和 Git 选项。
4. 执行前显示：
   - 将创建的项目
   - 技术栈
   - 将安装的主要依赖
   - AI 输出目标
   - 是否安装与初始化 Git
5. `install=false` 时，完成摘要先提示安装依赖，再提示 dev。
6. 安装失败时输出：
   - 已完成步骤
   - 失败步骤
   - 可直接复制的恢复命令
7. 增加 `--dry-run`，只输出计划，不写文件。

**兼容要求**

- 保留所有现有 CLI 参数。
- 显式参数优先级高于 Preset。
- Qoder 仍为新项目和无历史项目的默认工具。
- `enhance` 继续使用保存的工具选择。

**验收**

- 纯交互、全参数、混合参数三种模式测试通过。
- 用户能在一次确认页看懂最终结果。
- 取消操作不创建半成品项目。
- 安装失败不会只返回底层堆栈。
- `--dry-run` 前后文件系统无变化。

### 阶段 12：建立前端视觉与组件基线（⏸ 等待数据收集）

**目标**

让生成项目拥有可供 AI 模仿的真实 UI 参照，但不预设业务页面。

**恢复条件**

- 收集真实项目的视觉样本、设计令牌、常见业务状态和目标终端范围。
- 明确哪些视觉约束属于团队公共基线，哪些应保留为业务项目差异。

**任务**

1. 为三套框架提供一致的基础设计令牌：
   - 颜色
   - 字体
   - 间距
   - 圆角
   - 阴影
   - focus ring
2. 提供语义化应用壳：
   - `header`
   - `main`
   - 页面标题
   - 工程状态区
3. 示例状态只覆盖：
   - 默认
   - 加载
   - 空状态
   - 错误
4. 不引入 UI 框架，不生成营销页和虚构业务。
5. React、Vue、Next 视觉一致，但代码遵循各自框架习惯。
6. 增加键盘、焦点、颜色对比和移动端回流检查。

**验收**

- 三套项目在统一 viewport 下具有一致视觉语言。
- 首屏存在正确的 `main` landmark 和可见焦点样式。
- 320px 宽度无横向溢出。
- 示例页面不依赖图片、外部 API 或随机数据。
- 浏览器 smoke 测试验证核心结构和无控制台错误。

## P2：企业 AI 工作流与治理

### 阶段 13：沉淀最小 AI 工作流集（⏸ 等待数据收集）

**目标**

把团队重复执行的工程流程做成少而精的 Skills。

**恢复条件**

- 收集一段周期内的真实 AI 请求、失败案例和重复流程频率。
- 明确团队实际使用的 AI 工具、验证命令和需要统一的交付证据。

**首批 Skills**

1. `implement-feature`
   - 读取需求和现有实现
   - 确认影响边界
   - 最小实现
   - 定向测试
   - `verify`
2. `fix-bug`
   - 复现
   - 定位根因
   - 最小修复
   - 回归测试
3. `verify-change`
   - 根据 diff 选择定向检查
   - 最终执行质量门禁
   - 输出验证证据
4. `review-diff`
   - 先报告 bug 和兼容风险
   - 不自动修改
5. `design-to-code`
   - 要求视觉来源
   - 复用设计令牌
   - 实现后做浏览器对比

**任务**

1. 每个 Skill 单一职责。
2. 每个 Skill 提供明确触发描述。
3. Skills 引用 `AGENTS.md` 和 package scripts，不复制工程规则。
4. 增加触发测试：
   - 应触发场景
   - 不应触发场景
   - 冲突场景
5. 为 Skill 增加版本信息。
6. 保持框架专项 Skills 按技术栈推荐，不全量安装。

**验收**

- 每个 Skill 至少有 3 个正向和 3 个负向触发用例。
- 同一请求不会同时触发多个职责重叠 Skill。
- Skill 中不存在过期命令或不存在的目录。
- Qoder、Claude Code 的完整 Skill 目录复制测试通过。

### 阶段 14：MCP 与权限治理（✅ 已完成）

**目标**

让 MCP 成为受控能力，而不是不可复现的配置注入。

**任务**

1. 默认不启用 MCP。
2. MCP 包版本固定，不使用 `@latest`。
3. 配置前检查：
   - 命令是否可用
   - 必需环境变量是否存在
   - 是否需要网络
   - 是否具有写入权限
4. 不把密钥占位符写入可提交配置。
5. 移除与 AI 客户端原生能力重复的默认项。
6. 为每个 MCP 标记：
   - 用途
   - 权限级别
   - 必需环境变量
   - 支持工具
7. `enhance` 只增量添加，不覆盖用户配置。

**验收**

- 生成结果中不存在 `@latest` 和密钥占位符。
- 缺少环境变量时阻止写入并给出行动指引。
- 损坏 JSON 保持原样。
- 重复执行结果幂等。

### 阶段 15：精简、迁移与发布（✅ 发布准备完成，npm 发布待授权）

**目标**

删除无效资产，完成兼容验证和版本发布准备；公开发布单独授权。

**任务**

1. 删除已从发布目录排除的 Skill 源目录。
2. 删除 `.DS_Store`、`__pycache__` 等无效资产。
3. 合并 init/enhance 重复的质量工具生成器。
4. 删除复制生产实现的 smoke 脚本。
5. 停止向 `.fe-kit/rules` 写入编辑器不会读取的重复规则：
   - 先保留读取兼容。
   - 新项目停止生成。
   - 文档提供迁移说明。
6. 评估用明确的结构合并替代 `deepmerge`。
7. 更新操作手册、CHANGELOG 和迁移说明。
8. 验证 npm 包内容和真实安装执行。

**验收**

- 预计删除 4,500 行以上无效或重复内容。
- 不删除当前发布包仍依赖的资源。
- `npm pack --dry-run --json` 内容符合预期。
- 从打包产物执行 init/enhance 成功。
- 老项目 enhance 兼容测试通过。

## 7. 建议提交顺序

每个提交只完成一个可验证目标：

1. `refactor: introduce project profile`
2. `feat: allow projects without router or global state`
3. `fix: generate framework-specific rules`
4. `feat: generate canonical agents instructions`
5. `fix: align generated docs with project profile`
6. `feat: add real verification baseline`
7. `ci: enforce repository and template verification`
8. `feat: add intent-based init presets`
9. `feat: add dry-run and recovery summaries`
10. `feat: add shared visual baseline`
11. `feat: add enterprise ai workflows`
12. `fix: govern mcp versions and secrets`
13. `refactor: remove duplicated and excluded assets`
14. `docs: add migration and release guide`

禁止在同一个提交中同时重构数据模型、修改 UI 模板并清理旧资产。

## 8. 测试矩阵

### 核心生成矩阵

| Framework | Preset     | Router       | State         | Unit   | E2E        |
| --------- | ---------- | ------------ | ------------- | ------ | ---------- |
| React     | Minimal    | none         | none          | none   | none       |
| React     | Standard   | react-router | zustand       | vitest | none       |
| React     | Enterprise | react-router | redux-toolkit | vitest | playwright |
| Vue       | Minimal    | none         | none          | none   | none       |
| Vue       | Standard   | vue-router   | pinia         | vitest | none       |
| Vue       | Enterprise | vue-router   | pinia         | vitest | playwright |
| Next      | Minimal    | app-router   | none          | none   | none       |
| Next      | Standard   | app-router   | none          | vitest | none       |
| Next      | Enterprise | app-router   | zustand       | vitest | playwright |

### 每个 Standard / Enterprise 项目

必须执行：

```bash
pnpm install --frozen-lockfile
pnpm verify
```

至少对 React、Vue、Next 的 Standard 项目执行真实浏览器启动检查。

### 适配器测试

- Qoder：Rules、Skills、MCP、`AGENTS.md`
- Cursor：MDC scope、MCP、`AGENTS.md` 兼容
- Claude Code：Rules、Skills、MCP
- VS Code：Instructions、MCP
- 其他工具：保持已有路径和增量行为

适配器测试验证渲染格式，不重复测试项目业务模型。

## 9. 发布策略

### 兼容版本

先发布一个兼容版本：

- 引入 ProjectProfile 内部实现。
- 修正规则与文档。
- 保持旧默认值。
- 增加 `none`、Preset 和 `--dry-run`，但不强制启用。

### 行为升级版本

完成真实模板矩阵和团队试点后，再调整交互默认值：

- Standard 成为交互默认 Preset。
- 路由和状态管理按应用类型推荐，但允许 `none`。
- 提供一版兼容提示和迁移说明。

### 发布门禁

发布前必须通过：

1. 仓库 lint、typecheck、test、build。
2. 核心模板矩阵 install + verify。
3. 打包内容检查。
4. 从 npm tarball 执行真实 init。
5. 一个旧版 `.fe-kit` 项目执行 enhance。
6. Git diff 和迁移文档检查。

## 10. 风险与控制

### 风险 1：默认值变化影响现有自动化

控制：

- 显式参数行为不变。
- 先新增 Preset，再调整默认值。
- 保存旧配置解析 fixtures。

### 风险 2：规则收敛导致部分编辑器能力下降

控制：

- `AGENTS.md` 只承载通用基础契约。
- 保留各适配器必须的文件格式。
- 用实际工具路径和生成测试验证，而不是假设兼容。

### 风险 3：测试依赖增加模板体积

控制：

- Minimal 不默认安装测试框架。
- Standard 只安装 Vitest。
- Playwright 只进入 Enterprise。

### 风险 4：组合矩阵执行时间过长

控制：

- 单元测试覆盖全部组合决策。
- CI 只对核心矩阵做真实安装构建。
- 非核心适配器使用生成快照和幂等测试。

### 风险 5：enhance 覆盖用户配置

控制：

- 所有写入先解析并验证。
- 用户自定义文件默认保留。
- 增加 dry-run 和变更摘要。
- MCP 和 JSON 配置继续增量合并。

## 11. 里程碑

### M1：可信生成

包含阶段 8～10。

状态：✅ 已完成（2026-07-31）

完成标志：

- 项目事实统一。
- AI 规则不再跨框架污染。
- 三套 Standard 项目全部通过 `verify`。

### M2：可推广体验

包含阶段 11～12。

状态：⏸ 等待数据（阶段 11 已完成，阶段 12 暂缓）

完成标志：

- CLI 可以通过用途和 Preset 快速完成初始化。
- 失败可恢复。
- 三套项目具有一致、可访问的视觉基线。

### M3：企业工作流

包含阶段 13～15。

状态：🔄 部分完成（阶段 14 已完成，阶段 15 发布准备完成，阶段 13 暂缓）

完成标志：

- 最小 AI 工作流集可验证。
- MCP 可审计。
- 无效资产清理完成。
- 兼容迁移和发布验证完成。

## 12. 第一批实施范围

第一轮 M1 和 M2 阶段 11 已完成。根据 2026-07-31 的实施调整，阶段 12、13 等待真实数据后继续，阶段 14 和阶段 15 发布准备已先行完成。

第一批任务完成情况：

1. [x] 引入 `ProjectProfile` 和能力矩阵。
2. [x] 补充 `none` 路由、`none` 状态管理。
3. [x] 修复 Next、Vue、React 规则选择。
4. [x] 生成纯净、准确的 `AGENTS.md` 和 Copilot Instructions。
5. [x] 修复 README、bootstrap docs 和目录树。
6. [x] 用真实测试替换恒真 smoke test。
7. [x] 增加 `verify` 和仓库 ESLint CI。
8. [x] 完成 React、Vue、Next Standard 模板真实验证。

M2 阶段 11 完成情况：

1. [x] 用途与 Preset 驱动的分阶段交互。
2. [x] 路由、状态管理、测试与高级设置交互。
3. [x] 包管理器、依赖安装和 Git 选项。
4. [x] 执行前统一确认摘要。
5. [x] `--dry-run` 无文件写入。
6. [x] 取消无半成品、安装失败可恢复。
7. [x] 纯交互、全参数与混合参数测试。

后续任务状态：

1. [ ] 阶段 12：等待视觉、业务状态和终端样本后恢复。
2. [ ] 阶段 13：等待真实 AI 请求、失败案例和流程频率数据后恢复。
3. [x] 阶段 14：完成 MCP 版本、权限、密钥、预检和增量写入治理。
4. [x] 阶段 15：完成精简、迁移文档、npm 包内容和 tarball 运行验证。
5. [ ] 明确授权后发布 `fe-kit-cli@0.0.13`；当前 npm 公开版本为 `0.0.12`。
