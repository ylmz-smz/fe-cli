# fe-kit

前端项目脚手架 CLI：初始化新项目、增强现有项目，并管理开发工具、Skills、MCP 与框架规则（Vue / React / Next.js + TypeScript）。

完整使用说明见 [fe-kit CLI 操作手册](docs/fe-kit-cli-operation-manual.md)。

## 可选的 AI 配置与本机 ACP

```bash
fe-kit init --no-ai                        # 只建工程，保留验证脚本和 CI
fe-kit ai analyze --json                   # 查看已有项目的依赖、目录和验证脚本
fe-kit ai context                          # 预览当前项目的入口、参考文件和验证命令
fe-kit ai skills --task "修复重复提交"       # 查看可选 Skills 和任务建议
fe-kit ai init --yes --dry-run             # 预览，不写文件
fe-kit ai init --dev-tools qoder --yes     # 只配置 AI，保留工程工具
fe-kit ai doctor                           # 检查已管理的配置
fe-kit ai providers scan                   # 离线查看本地命令与注册的网关
fe-kit ai providers scan --probe --json    # 启动候选并进行 ACP v1 握手
fe-kit ai providers use                    # 交互选择本机默认供应方
```

已有脚本继续默认选择 Qoder。交互时可以取消所有编辑器。已有项目运行 `enhance --no-ai` 只跳过本次 AI 写入，不删除已有文件。使用 `ai init --acp` 可在配置项目时选择供应方，非交互模式使用 `--provider <id>`。编辑器与本机供应方独立选择。

扫描不安装软件。仅在确认本机命令可信时使用 `--probe`、`test`、`use` 或选择供应方。握手不验证登录、额度或模型推理。详见[操作手册](docs/fe-kit-cli-operation-manual.md#本机-acp-与项目-ai-配置)。

### 项目上下文和前端工作流

在前端应用所在目录执行 `fe-kit ai context` 可预览当前项目。启用 AI 时会生成 `.fe-kit/context.md`，供编码助手查找项目入口、相似页面、请求封装、状态管理和可用检查。`fe-kit ai doctor` 会报告过期状态，`fe-kit ai context --write` 可单独刷新。团队手工修改过的内容会保留。

运行 `fe-kit ai skills --task "按设计稿实现商品详情页"` 可查看推荐的 `design-to-code` 工作流。使用 `fe-kit ai init --skills design-to-code,verify-change --yes` 给项目添加所选工作流。任务匹配只在本机给建议，不会启动模型或执行任务。详见[工作流与项目上下文](docs/fe-kit-cli-operation-manual.md#工作流与项目上下文)。

### 注册网关和自定义 ACP

先在终端环境中设置 `TEAM_AI_KEY`。以下命令中的地址和模型名需要换成网关实际提供的值。

```bash
fe-kit ai providers add team --type gateway --base-url https://gateway.example.com/v1 --model coder --api-key-env TEAM_AI_KEY
fe-kit ai providers models team
fe-kit ai providers test team
fe-kit ai run "设计订单列表的分页方案" --provider team
fe-kit ai run "修复订单列表分页" --provider team --agent opencode --verify auto --repair 1 --review
fe-kit ai providers add local-dev --type acp --command my-agent --arg=--acp
```

直连网关默认只返回文本建议。显式指定 `--agent opencode` 时，使用本机 OpenCode 的工具执行编码。网关需兼容 Chat Completions，编码还需支持流式工具调用。设备配置仅保存密钥环境变量名。详见[网关和自定义注册](docs/fe-kit-cli-operation-manual.md#网关和自定义注册)。

### 预览网关建议的代码改动

已注册网关后，在应用目录运行以下命令。无需安装 OpenCode。

```bash
fe-kit ai run "修复订单列表切换筛选后页码没有重置" --provider team --patch --dry-run
fe-kit ai run "修复订单列表切换筛选后页码没有重置" --provider team --patch
```

第一条只在本地查找候选片段。第二条用空格选择片段，回车后核对源码和网关地址，确认后请求一次模型。也可以用 `--source src/pages/Orders.vue:10-45` 指定范围。CLI 在内存中校验修改并展示 diff，不写文件或执行脚本。`--yes` 单独使用不会授权发送源码。详见[补丁预览](docs/fe-kit-cli-operation-manual.md#网关补丁预览)。

### 授权网关补丁写入与修复

在可信 Git 项目的交互终端中，加上 `--apply` 后可以在审阅完整差异后确认写入。

```bash
fe-kit ai run "修复订单筛选没有重置页码" --provider team --patch --apply --verify auto --repair 1
```

每轮分别确认发送和写入。`--verify auto` 在写入后执行项目脚本，脚本拥有本机权限。`--repair 1` 在检查失败后最多追加一轮，经确认发送更新片段和筛选后的诊断，再审阅新的 diff。完整文件快照保存在本机 `~/.fe-kit/runs/`。按输出的 `fe-kit ai rollback <id> --dry-run` 预览恢复范围。详见[授权写入与恢复](docs/fe-kit-cli-operation-manual.md#授权写入与恢复)。

### 验收组件和页面交互

已有 Vitest 或 Playwright 测试的项目，可以不接模型，单独运行验收。将路径替换为项目内已有的测试文件。选择场景时，在测试标题中单独写上 `@pagination` 或 `@double-submit`。

```bash
fe-kit ai accept --component tests/orders.test.tsx --browser e2e/orders.spec.ts --scenario pagination
fe-kit ai run "修复筛选后分页不重置" --provider team --patch --apply \
  --component tests/orders.test.tsx --browser e2e/orders.spec.ts --scenario pagination --verify build
```

也可以只选一层，省略场景时验收指定文件。带验收参数的 ACP 或授权网关任务会先跑基线，改完再跑同一组用例。构建通过单独报告。无匹配用例、运行环境缺失或用例被改动时标为待验证。详见[前端专项验收](docs/fe-kit-cli-operation-manual.md#前端专项验收)。

### 运行一次 ACP 编码任务

在可信的前端应用目录执行，首次可用 `--dry-run` 查看将要发送的完整提示。

```bash
fe-kit ai run "给订单列表增加日期筛选" --dry-run
fe-kit ai run "给订单列表增加日期筛选" --provider opencode --verify typecheck
fe-kit ai run "审查当前 diff 的兼容风险" --skill review-diff
fe-kit ai run "修复重复提交并补测试" --provider opencode --verify auto --repair 1 --review
```

`--verify auto` 按项目已有脚本选择检查。`--repair 1` 在检查失败时最多额外启动一次会话，发送筛选过的诊断并重新验证。`--review` 在本地展示本次差异，并将可恢复文件的前后版本存入 `~/.fe-kit/runs/`。可用 `fe-kit ai rollback <id> --dry-run` 预览恢复范围，去掉 `--dry-run` 后确认执行。三项能力均需主动开启。详见[验证、修复与回滚](docs/fe-kit-cli-operation-manual.md#验证修复与回滚)。

优先使用本次 `--provider`，其次使用设备默认值。没有默认值时可在交互终端临时选择。本地 Agent 继承当前环境和登录状态，可能修改文件、运行工具、向模型传输代码并产生费用。请先检查项目和供应方配置。`--yes` 仅确认启动，非交互模式会拒绝 ACP 授权请求。详见[执行与权限](docs/fe-kit-cli-operation-manual.md#运行-acp-编码任务)。

## 当前重要变更

- **TSLint 已移除**：TSLint 早在 2019 年即被官方废弃，fe-kit 不再提供 TSLint 选项与生成器。请使用 ESLint + `typescript-eslint`（已为默认）。
- **配置输出路径变更**：Skills、Rules、MCP 不再写入 `.fe-kit/` 作为编辑器配置，改为直接写入各编辑器标准目录（见下文）。如果你之前依赖 `.fe-kit/skills.json` 或 `.fe-kit/mcp.json` 作为编辑器读取入口，需手动迁移。
- **Qoder 成为默认适配目标**：新项目和无历史配置的增强流程默认选择 Qoder；已有项目继续沿用 `.fe-kit/` 中保存的工具选择。

## 编辑器配置输出

`init` / `enhance` 执行后，根据选择的开发工具，配置会写入以下**编辑器标准目录**：

| 编辑器 | Rules | Skills | MCP |
| ------ | ----- | ------ | --- |
| **Qoder** | `.qoder/rules/*.md` | `.qoder/skills/<id>/SKILL.md` | `.mcp.json`（`mcpServers`） |
| **Cursor** | `.cursor/rules/*.mdc` | `.cursor/skills/<id>/SKILL.md` | `.cursor/mcp.json`（`mcpServers`） |
| **Claude Code** | `.claude/rules/*.md` | `.claude/skills/<id>/SKILL.md` | `.mcp.json`（`mcpServers`） |
| **VS Code + Copilot** | `.github/instructions/*.instructions.md` | `.github/skills/<id>/SKILL.md` | `.vscode/mcp.json`（`servers`） |
| **CodeBuddy CN** | `.codebuddy/rules/*.mdc` | `.codebuddy/skills/<id>/SKILL.md` | `.mcp.json`（`mcpServers`） |
| **Trae** | `.trae/rules/*.md` | `.trae/rules/<id>.md` | `.trae/mcp.json`（`mcpServers`） |
| **IDEA** | `.idea/fe-kit/rules/*.md` | —（占位集成） | —（占位集成） |

`.fe-kit/` 目录仍用于存储 fe-kit 内部元数据（`project.json`、`skills.json`、`mcp.json`、`tools.json` 等），但不再作为编辑器配置的输出目标。

## 环境要求

- Node.js ≥ 18
- **pnpm** ≥ 9（本仓库通过 `packageManager` 固定版本，建议启用 [Corepack](https://nodejs.org/api/corepack.html)：`corepack enable`）

## 包管理与发布

- 仅使用 **pnpm** 安装依赖；勿提交 `package-lock.json`（已在 `.gitignore` 中忽略）。
- 发布目标为 **npm** 公共仓库（`publishConfig.registry` 已指向 `https://registry.npmjs.org/`）。
- **版本与变更记录** 使用 [Changesets](https://github.com/changesets/changesets)：
  1. 完成功能或修复后：`pnpm changeset`，按提示选择 semver  bump 并写摘要。
  2. 准备发版：`pnpm version-packages`（更新 `package.json` 版本并写入 `CHANGELOG.md`），提交改动。
  3. 发布：`pnpm release`（先 `build`，再 `changeset publish`；`prepublishOnly` 也会保证发布前构建）。

首次发包前需在 npm 登录：`npm login`（或 `pnpm publish` 使用的同一 npm 身份）。

## 安装与运行

发布包名为 `fe-kit-cli`，命令名为 `fe-kit`。

直接全局安装：

```bash
pnpm add -g fe-kit-cli
fe-kit --help
```

在仓库里本地运行：

```bash
pnpm install
pnpm run build
node dist/cli.mjs --help
```

本地 link 成全局命令：

```bash
pnpm run build
pnpm link --global
fe-kit --help

# 用完可执行
pnpm unlink --global fe-kit-cli
```

当前 CLI 帮助输出如下：

```text
Usage: fe-kit [options] [command]

Frontend project scaffold CLI - init, enhance, and manage your dev environment.

Options:
  -V, --version   output the version number
  -h, --help      display help for command

Commands:
  init            Initialize a new frontend project with Vue, React, or Next.js + TypeScript
  enhance         Enhance an existing frontend project with dev tools, skills, MCP, and rules
  ai              Configure frontend AI tools and local ACP providers
  help [command]  display help for command
```

## 使用说明

### 1. 初始化新项目

在任意目录运行：

```bash
fe-kit init
```

`init` 会按顺序询问这些信息：

1. 项目名与目标路径。
2. 项目用途：Web App、后台管理或门户。
3. 工程 Preset：Minimal、Standard 或 Enterprise。
4. 框架与构建工具。
5. 路由、状态管理、单元测试与端到端测试。
6. 开发工具适配，默认选择 `qoder`。
7. 高级设置：质量工具、Skills、MCP 与 feature domains。
8. 包管理器、依赖安装和 Git 初始化选项。
9. 在统一确认摘要中检查最终方案后再执行。

执行完成后，CLI 会：

1. 生成对应模板项目。
2. 按 bootstrap conventions 生成 `src/core`、`src/features`、`docs`、`plan` 等目录骨架。
3. 为部分空目录写入 `.gitkeep`，用于保留目录结构；当目录已有真实文件，或你不想保留空目录时，这些 `.gitkeep` 可以直接删除。
4. 写入 `docs/bootstrap/` 下的 checklist、prompt 和脚手架说明。
5. 生成项目级 `.github/copilot-instructions.md` 基础约束。
6. 写入 lint/format 相关配置。
7. 生成项目 README。
8. 写入 `.fe-kit/` 元数据。
9. 按所选工具写入 rules、skills、MCP 配置。

### 2. 增强已有项目

进入已有项目根目录后运行：

```bash
fe-kit enhance
```

`enhance` 要求当前目录至少存在 `package.json`。执行时会先自动识别：

1. 项目名。
2. 框架与构建工具。
3. 是否存在 TypeScript。
4. 是否已经初始化 Git。

随后进入交互选择：

1. 要写入配置的开发工具。
2. 要安装/配置的质量工具。
3. 与检测到的框架匹配的推荐 Skills。
4. 要补充的 MCP 服务。

当前默认勾选策略与 `init` 不同：

1. 默认选中 `eslint`、`prettier`、`editorconfig`。
2. `stylelint` 默认不选。
3. `commitlint` 默认不选。
4. Skills 有历史记录时保留原选择；没有记录时使用框架推荐。

执行完成后，CLI 会在保留现有项目基础上更新 `.fe-kit/` 元数据，并把新增配置合并到对应工具目录。

### 2.1 非交互模式（适合 CI）

`init` 与 `enhance` 已支持通过参数运行，搭配 `--yes` 可跳过交互。

`init` 示例：

```bash
fe-kit init \
  --project-name demo-app \
  --project-path ./demo-app \
  --framework react \
  --router react-router \
  --state-management zustand \
  --bundler vite \
  --lint-tools eslint,prettier,editorconfig \
  --dev-tools qoder,cursor \
  --skills design-taste-frontend,frontend-patterns \
  --mcp-servers context7 \
  --feature-domains auth,dashboard \
  --app-type admin \
  --preset enterprise \
  --unit-testing vitest \
  --e2e-testing playwright \
  --install true \
  --package-manager pnpm \
  --git-init true \
  --git-commit true \
  --git-message "chore: initialize project" \
  --yes
```

`enhance` 示例：

```bash
fe-kit enhance \
  --dev-tools qoder,cursor \
  --quality-tools eslint,prettier,editorconfig,commitlint \
  --skills tdd-workflow \
  --mcp-servers context7 \
  --yes
```

参数说明：

1. `--yes`：对未显式传入的项使用默认值。
2. `--dry-run`：打印完整生成计划，不创建目录或写入文件。
3. `--preset`：选择 `minimal|standard|enterprise`；显式参数始终覆盖 Preset 默认值。
4. `--app-type`：记录项目用途，可选 `web-app|admin|portal`。
5. `init` 默认会安装依赖（`--install` 默认为 `true`），可显式传 `--install false` 关闭。
6. `--package-manager` 可指定 `pnpm|npm|yarn|bun`，默认 `pnpm`。
7. Git 自动化默认关闭：`--git-init true` 初始化仓库，`--git-commit true` 创建首提交，提交信息可由 `--git-message` 指定。

### 3. 内置能力范围

当前脚手架内置的主要选择项如下：

1. 框架：`vue`、`react`、`next`。
2. 构建工具：`vite`、`webpack`、`rspack`、`next`（仅 Next.js）。
3. 开发工具：`qoder`、`cursor`、`claude-code`、`vscode`、`codebuddy-cn`、`trae`、`idea`。
4. MCP：`context7`、`exa-search`；默认不启用，包版本固定且写入前执行权限预检。
5. 交互模式展示技术栈推荐项、已保存的选择和可选的前端工作流。`--skills` 可显式启用专项能力。

默认推荐矩阵：

| 技术栈 | 推荐 Skills |
|--------|-------------|
| React | `design-taste-frontend`、`frontend-patterns` |
| Next.js | `design-taste-frontend`、`frontend-patterns` |
| Vue | `design-taste-frontend`、`vue-best-practices` |
| Vue + Vue Router | 追加 `vue-router-best-practices` |
| Vue + Pinia | 追加 `vue-pinia-best-practices` |
| Nuxt（enhance） | `design-taste-frontend`、`vue-best-practices` |

管理后台（`appType=admin`）将设计推荐换成 `implement-feature`。同时检测到 UI 库和请求入口时也会推荐该工作流。声明了 `@playwright/test` 的前端项目追加 `e2e-testing`。已识别的 Vue 2 与 Nuxt 2 跳过 Vue 3 专项推荐。已保存的选择优先，显式传入 `--skills` 只配置本次指定项，保留已安装的文件。

`eval-harness`、旧版 `frontend-design`、`ui-ux-pro-max`、`using-superpowers` 和
`verification-loop` 已从源码与发布包移除：它们分别存在运行时耦合、能力重叠或体积过大的问题。

### 4. 输出结果怎么看

执行 `init` 或 `enhance` 后，建议优先检查这些位置：

1. `.fe-kit/project.json`：项目基础元数据。
2. `.fe-kit/skills.json`：启用的内置技能记录。
3. `.fe-kit/mcp.json`：MCP 记录与适配状态。
4. `.fe-kit/tools.json`：选中的开发工具记录。
5. 对应编辑器目录：例如 `.qoder/`、`.cursor/`、`.claude/`、`.vscode/`、`.github/`、`.trae/`、`.idea/fe-kit/`。

## 开发与构建

```bash
pnpm install
pnpm run build    # 产出 dist/
pnpm run dev      # tsup watch
pnpm run typecheck
```

## Smoke 校验

用于验证脚手架稳定性与模板可运行性：

```bash
# 模板矩阵全量冒烟（react/vue × vite/webpack/rspack，next × next）
pnpm run test:smoke:templates

# 一键执行全部 smoke
pnpm run test:smoke
```

## 命令

| 命令 | 说明 |
| ---- | ---- |
| `init` | 交互式初始化 Vue、React 或 Next.js + TypeScript 项目 |
| `enhance` | 在已有前端项目中叠加开发工具、Skills、MCP、规则等 |

## 仓库结构（节选）

- `src/` — CLI 源码、模板、规则与内置资源
- `src/adapters/` — 各编辑器输出适配（Cursor / Claude Code / VS Code / CodeBuddy / Trae / IDEA）
- `src/rules/` — 内置规则 Markdown 源（按 common / react / vue 分类）
- `src/skills/` — 技能目录（`catalog.ts` + 各 `<skill>/SKILL.md` 预设模板，构建时拷贝到 `dist/skills/`）
- `src/constants/dependency-versions.ts` — 脚手架版本矩阵单一来源（模板依赖/生成器依赖统一从这里维护）
- `dist/` — 构建产物（发布内容）
- **`plan/`** — 见下文

## `plan/` 目录

用于存放**与代码实现解耦**的规划和协作材料，便于长期维护与对齐方向：

- **现有方案**：已采纳或正在执行的技术方案、架构决策记录等
- **后续计划**：路线图、里程碑、待启动功能的概要说明
- **待办与跟踪**：任务清单、复盘要点、会议结论摘要等

建议按主题或时间分子目录或文件命名（例如 `plan/2026-q2-roadmap.md`），避免与 `src/` 内的可执行逻辑混放。该目录不参与 CLI 打包；新增文档无需改构建配置。
