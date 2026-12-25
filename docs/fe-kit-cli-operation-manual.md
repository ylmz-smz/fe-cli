# fe-kit CLI 操作手册

> 适用版本：`fe-kit-cli@0.0.13`
> npm 包：`fe-kit-cli`  
> CLI 命令：`fe-kit`

升级项目请同时阅读 [0.0.13 迁移说明](migration-0.0.13.md) 和仓库根目录 `CHANGELOG.md`。

## 1. 工具用途

`fe-kit` 用于：

- 初始化 Vue、React、Next.js + TypeScript 项目
- 为已有项目补充代码质量工具
- 为 Qoder 等编辑器写入 Rules、Skills 和 MCP 配置
- 生成统一的 feature slice 目录、工程文档和 `.fe-kit` 元数据

新项目默认适配 Qoder。

## 2. 环境要求

- Node.js 18 或更高版本
- 推荐 pnpm 9 或更高版本

检查环境：

```bash
node --version
pnpm --version
```

如果未启用 pnpm：

```bash
corepack enable
corepack prepare pnpm@9.15.9 --activate
```

## 3. 安装与升级

### 3.1 免安装运行

推荐首次使用时直接运行：

```bash
pnpm dlx fe-kit-cli@latest --help
```

也可以使用 npm：

```bash
npm exec --yes --package=fe-kit-cli@latest -- fe-kit --help
```

### 3.2 全局安装

```bash
pnpm add -g fe-kit-cli@latest
fe-kit --version
```

预期版本：

```text
0.0.13
```

### 3.3 升级

```bash
pnpm update -g fe-kit-cli
fe-kit --version
```

### 3.4 卸载

```bash
pnpm remove -g fe-kit-cli
```

卸载 CLI 不会删除已经生成的项目和编辑器配置。

## 4. 快速开始

### 4.1 初始化新项目

```bash
fe-kit init
```

交互流程：

1. 输入项目名和保存路径
2. 选择项目用途与 Minimal、Standard 或 Enterprise Preset
3. 选择框架、构建工具、路由、状态管理与测试能力
4. 选择编辑器，Qoder 默认启用
5. 在高级设置中选择质量工具、Skills、MCP 和业务域
6. 选择包管理器、安装依赖和 Git 初始化行为
7. 在统一摘要中确认后执行

默认行为：

- 使用 Standard Preset
- 编辑器选择 Qoder
- 自动选择与框架匹配的 Skills
- 自动安装依赖
- 不自动初始化 Git

使用 `fe-kit init --dry-run` 可查看相同的最终计划，但不会创建目录或写入文件。

### 4.2 增强已有项目

进入包含 `package.json` 的项目根目录：

```bash
cd existing-project
fe-kit enhance
```

CLI 会检测框架、路由、状态管理、构建工具和 TypeScript，并推荐适用的 Skills。项目存在 `.fe-kit` 历史记录时，优先保留原选择。

## 5. 框架选择规则

| 框架 | 路由 | 状态管理 | 构建工具 |
|------|------|----------|----------|
| Vue | `vue-router` | `pinia`、`vuex` | `vite`、`webpack`、`rspack` |
| React | `react-router` | `redux-toolkit`、`zustand`、`mobx` | `vite`、`webpack`、`rspack` |
| Next.js | `next-app-router` | `redux-toolkit`、`zustand` | `next` |

路由由框架自动确定。非交互模式中只有需要覆盖默认值时才传入 `--router`。

## 6. Skills 推荐规则

交互模式展示技术栈推荐项、已保存的选择和五项可选的前端工作流。可运行 `fe-kit ai skills` 查看完整目录。

| 技术栈 | 默认推荐 |
|--------|----------|
| React | `design-taste-frontend`、`frontend-patterns` |
| Next.js | `design-taste-frontend`、`frontend-patterns` |
| Vue | `design-taste-frontend`、`vue-best-practices` |
| Vue + Vue Router | 追加 `vue-router-best-practices` |
| Vue + Pinia | 追加 `vue-pinia-best-practices` |
| Nuxt（enhance） | `design-taste-frontend`、`vue-best-practices` |

管理后台（`appType=admin`）将设计推荐换成 `implement-feature`。同时检测到 UI 库和请求入口时也会推荐该工作流。声明了 `@playwright/test` 的前端项目追加 `e2e-testing`。已识别的 Vue 2 与 Nuxt 2 跳过 Vue 3 专项推荐。已保存的选择优先，显式传入 `--skills` 只配置本次指定项，保留已安装的文件。

需要 TDD、安全审查、E2E 或 Vue 调试能力时，可以通过 `--skills` 显式指定对应 Skill。显式参数会覆盖默认推荐。

## 7. 初始化命令示例

### 7.1 React + Vite + Zustand

```bash
fe-kit init \
  --project-name react-admin \
  --project-path ./react-admin \
  --framework react \
  --state-management zustand \
  --bundler vite \
  --lint-tools eslint,prettier,editorconfig \
  --dev-tools qoder \
  --feature-domains auth,dashboard,system \
  --mcp-servers context7 \
  --package-manager pnpm \
  --git-init true \
  --git-commit true \
  --yes
```

未传入 `--skills` 时，会自动使用 React 推荐项。

### 7.2 Vue + Vite + Pinia

```bash
fe-kit init \
  --project-name vue-admin \
  --project-path ./vue-admin \
  --framework vue \
  --state-management pinia \
  --bundler vite \
  --lint-tools eslint,prettier,editorconfig \
  --dev-tools qoder \
  --feature-domains auth,dashboard,system \
  --mcp-servers context7 \
  --package-manager pnpm \
  --yes
```

默认写入 Vue、Vue Router、Pinia 和设计相关 Skills。

### 7.3 Next.js

```bash
fe-kit init \
  --project-name next-portal \
  --project-path ./next-portal \
  --framework next \
  --state-management zustand \
  --bundler next \
  --lint-tools eslint,prettier,editorconfig \
  --dev-tools qoder \
  --feature-domains auth,portal \
  --package-manager pnpm \
  --yes
```

### 7.4 仅生成文件，不安装依赖

```bash
fe-kit init \
  --project-name demo \
  --project-path ./demo \
  --framework react \
  --state-management zustand \
  --bundler vite \
  --install false \
  --yes
```

## 8. 增强命令示例

### 8.1 交互增强

```bash
cd existing-project
fe-kit enhance
```

### 8.2 非交互增强

```bash
fe-kit enhance \
  --dev-tools qoder \
  --quality-tools eslint,prettier,editorconfig \
  --mcp-servers context7 \
  --yes
```

未传入 `--skills` 且项目没有历史记录时，会根据检测到的框架使用推荐 Skills。

### 8.3 显式指定专项 Skills

```bash
fe-kit enhance \
  --dev-tools qoder \
  --quality-tools eslint,prettier,editorconfig \
  --skills design-taste-frontend,frontend-patterns,tdd-workflow,security-review \
  --mcp-servers context7 \
  --yes
```

## 9. MCP 使用说明

| ID | 用途 | 额外配置 |
|----|------|----------|
| `context7` | 获取最新依赖库文档 | 无 |
| `exa-search` | 实时网络搜索 | 运行 CLI 前设置 `EXA_API_KEY` |

MCP 默认不启用。内置包均固定版本，写入前会检查 `npx`、目标目录权限、支持工具和必需环境变量。`context7` 与 `exa-search` 都需要网络读取权限。

选择 `exa-search` 前，在当前终端设置 `EXA_API_KEY`。CLI 只检查变量是否存在，不会把密钥或占位符写入项目文件。同名 MCP 已存在时保留用户配置，重复执行保持幂等。

## 10. Qoder 配置位置

默认选择 Qoder 时生成：

```text
project/
├── .qoder/
│   ├── rules/
│   │   └── *.md
│   └── skills/
│       └── <skill-id>/
│           ├── SKILL.md
│           ├── references/
│           ├── scripts/
│           └── assets/
├── .mcp.json
└── .fe-kit/
    ├── project.json
    ├── tools.json
    ├── skills.json
    └── mcp.json
```

说明：

- `.qoder/` 是 Qoder 实际读取的 Rules 和 Skills
- `.mcp.json` 是 Qoder MCP 配置
- `.fe-kit/` 只保存脚手架元数据
- 重复执行时不会覆盖已有 Qoder Skill 目录
- 自定义过的 Qoder Rule 会被保留
- MCP 使用增量合并，不覆盖其他服务器配置

## 11. 其他编辑器输出位置

| 编辑器 | Rules | Skills | MCP |
|--------|-------|--------|-----|
| Qoder | `.qoder/rules/*.md` | `.qoder/skills/<id>/` | `.mcp.json` |
| Cursor | `.cursor/rules/*.mdc` | `.cursor/skills/<id>/SKILL.md` | `.cursor/mcp.json` |
| Claude Code | `.claude/rules/*.md` | `.claude/skills/<id>/` | `.mcp.json` |
| VS Code + Copilot | `.github/instructions/*.instructions.md` | `.github/skills/<id>/SKILL.md` | `.vscode/mcp.json` |
| CodeBuddy CN | `.codebuddy/rules/*.mdc` | `.codebuddy/skills/<id>/SKILL.md` | `.mcp.json` |
| Trae | `.trae/rules/*.md` | `.trae/rules/<id>.md` | `.trae/mcp.json` |
| IDEA | `.idea/fe-kit/rules/*.md` | 暂未支持 | 暂未支持 |

## 12. 生成后的检查

进入新项目后执行：

```bash
cd <project-path>
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build
pnpm dev
```

根据项目模板和选择的质量工具，部分命令可能不存在。以生成后的 `package.json` 为准。

建议同时检查：

```bash
git status
```

确认 `.qoder/`、`.mcp.json`、`.fe-kit/` 和工程配置均在预期变更范围内。

## 13. CI 中使用

CI 中建议固定版本，避免 `latest` 自动升级造成生成结果变化：

```bash
pnpm dlx fe-kit-cli@0.0.13 init \
  --project-name ci-demo \
  --project-path ./ci-demo \
  --framework react \
  --state-management zustand \
  --bundler vite \
  --dev-tools qoder \
  --install false \
  --yes
```

CI 必须显式提供所有会影响结果的参数，并使用 `--yes` 关闭交互。

## 14. 常见问题

### 14.1 `fe-kit: command not found`

检查全局安装：

```bash
pnpm list -g fe-kit-cli
pnpm bin -g
```

也可以直接使用：

```bash
pnpm dlx fe-kit-cli@latest --help
```

### 14.2 `Could not detect a project`

`enhance` 必须在包含 `package.json` 的项目根目录运行：

```bash
cd your-project
fe-kit enhance
```

### 14.3 框架、路由或构建工具不匹配

按照“框架选择规则”表使用组合。例如 Next.js 必须使用：

```text
next + next-app-router + next
```

### 14.4 MCP JSON 无法解析

CLI 不会覆盖损坏的 JSON。先修复 `.mcp.json` 或对应编辑器 MCP 文件中的语法错误，再重新执行。

可以使用以下命令检查：

```bash
node -e "JSON.parse(require('node:fs').readFileSync('.mcp.json', 'utf8'))"
```

### 14.5 Exa MCP 无法使用

确认运行 `fe-kit` 的终端已设置 `EXA_API_KEY`，并确认 AI 工具继承了同一环境变量。项目配置中不会写入该密钥。

### 14.6 不希望自动启用推荐 Skills

交互模式下取消全部选择；非交互模式可以显式传入实际需要的最小 Skill 集。

## 15. 获取帮助

```bash
fe-kit --help
fe-kit init --help
fe-kit enhance --help
```

查看 npm 当前版本：

```bash
npm view fe-kit-cli version
```

## 本机 ACP 与项目 AI 配置

### 选择接入方式

- 新项目运行 `fe-kit init --no-ai`，或在编辑器多选框取消所有选项。仅保留工程文件、工程元数据和所选工程工具。以后运行 `fe-kit ai init` 即可增加 AI 配置。
- 已有项目使用 `fe-kit ai init` 或 `fe-kit enhance --ai-only`。只补充缺失的项目指令、编辑器配置和元数据，保留已有 AGENTS.md、规则及 Skill 目录。不会修改依赖、质量工具或 VS Code 扩展推荐。缺少 SKILL.md 的同名目录请先检查并手动修复。
- 普通 `enhance` 仍可配置工程工具。使用 `--no-ai` 可跳过本次 AI 配置，已有 AI 文件仍由编辑器正常读取。使用 `--dry-run` 查看计划。`--no-ai` 与明确指定的编辑器、Skill、MCP、ACP 选项不能同时使用。
- 未指定编辑器时沿用已有选择，首次启用默认选 Qoder。可显式指定 `--dev-tools qoder,cursor`、`--skills vue-debug-guides` 或 `--mcp-servers context7`。已有的同名 MCP 服务会保留。仅对可信项目启用外部工具。

项目级 Skills 的目录约定可查阅 [Cursor](https://cursor.com/docs/context/skills)、[VS Code](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference) 和 [CodeBuddy](https://www.codebuddy.ai/docs/ide/Features/Skills) 的文档。

### 工作流与项目上下文

在目标应用的 package.json 所在目录运行以下命令。多包仓库请进入具体前端包。

```bash
fe-kit ai analyze --json
fe-kit ai context
fe-kit ai skills --task "修复筛选切换后列表被旧响应覆盖" --json
fe-kit ai init --skills fix-bug,verify-change --yes --dry-run
fe-kit ai init --skills fix-bug,verify-change --yes
fe-kit ai doctor --json
```

`ai skills` 列出内置目录、当前项目保存的选择和推荐原因。没有 package.json 时也可以查目录。`--task` 通过本地中英文关键词建议至多一个工作流，无法判断时 JSON 中的 `workflow` 为 `null`。建议不会自动安装、发出模型请求或执行验证脚本。实际调用取决于编辑器。

| 工作流 | 适合的任务 | 重点 |
|---|---|---|
| `implement-feature` | 给订单表增加日期筛选 | 路由、请求、表单、缓存和失败状态 |
| `fix-bug` | 修复弹窗切换记录时的数据错位 | 最小复现、根因和回归用例 |
| `verify-change` | 只验证修复是否生效 | 选择检查、记录证据及未验证项 |
| `review-diff` | 审查本地变更的兼容风险 | 只读检查、触发条件和文件位置 |
| `design-to-code` | 按截图还原详情页 | 复用组件、响应式布局和同视口比较 |

`ai context` 默认只输出 Markdown。`init`、`enhance` 和 `ai init` 在启用 AI 时生成或刷新 `.fe-kit/context.md`。新生成的 AGENTS.md 提供入口，已有团队指引不改写。使用 `--no-ai` 跳过生成。`ai context --write` 可单独刷新文件。不会覆盖手工维护的版本。

`ai doctor --json` 的 `context` 为 `current` 时表示与本次静态分析一致，`stale` 表示生成内容已过期并返回非零退出码。旧项目尚未生成时显示 `missing`，手工维护的文件显示 `custom`。

分析读取项目清单及 fe-kit 元数据，检查常用源码目录的文件名和配置文件路径。每类最多遍历 16 个目录、选取 4 个样例。跳过源目录中的符号链接，不读取业务源码正文或 .env，也不执行脚本。入口、路由和请求封装均为候选，需要核对实际调用方。包管理器无法确定时仅列脚本名。共享项目上下文前请确认其中的相对路径可以公开。

### 项目检查

`fe-kit ai analyze --json` 从依赖声明、常用目录、锁文件和 scripts 推断项目信息。版本来自声明范围，不代表实际安装版本。不会运行项目脚本。

`fe-kit ai doctor --json` 检查受管理的文件、MCP 配置和已选供应方路径。有问题返回非零退出码。静态检查无法确认编辑器是否加载了配置。

### 本机供应方

```bash
fe-kit ai providers scan
fe-kit ai providers list --json
fe-kit ai providers test opencode
fe-kit ai providers scan --probe --json
fe-kit ai providers use opencode
fe-kit ai providers use none
fe-kit ai init --dev-tools qoder --provider opencode --yes
```

`scan` 与 `list` 合并内置候选、设备注册的 ACP 和网关。命令从 PATH、常用目录或指定的绝对路径查找，跳过当前项目内的命令和 node_modules 下的搜索目录。Windows 当前仅检测 exe 文件。`scan --probe` 执行找到的 ACP 候选，不请求网关。`test` 只检测指定项，`use` 选择 ACP 时需通过握手，选择网关时仅检查本地配置和凭据。`use none` 仅清除设备偏好。没有自动安装、自动登录或推理请求。

Qoder 使用 [Qoder CLI 官方 ACP 启动命令](https://docs.qoder.com/cli/acp) `qoder --acp`。编辑器已安装时也需要单独确认终端能找到该命令。

探测使用临时工作目录和 HOME，只发送 ACP v1 initialize，不授予客户端文件或终端能力。临时目录不提供操作系统沙箱，外部程序仍可自行访问本机和网络。请先用普通扫描核对命令路径。设备偏好和自定义注册项位于 `~/.fe-kit/providers.json`。原先只包含 `defaultProvider` 的配置仍然有效。fe-kit 不会从项目导入 Provider 注册项。

| 状态 | 含义 |
| --- | --- |
| not-installed | 在当前搜索目录中没有找到 |
| installed | 找到可执行文件，尚未验证 ACP 或只识别到普通 CLI |
| compatible | 收到 ACP v1 初始化响应，账号和额度未验证 |
| unsupported | 返回的协议版本不匹配 |
| timeout / error | 超时、初始化或网关请求失败 |
| configured / missing-key | 网关静态配置可用或缺少有效的密钥环境变量 |
| listed / model-missing | 网关目录包含或未列出配置的模型，推理权限仍需实测 |

项目的编辑器配置目标和本机 ACP 供应方独立。例如可以为 Qoder 写入项目规范，同时选用 OpenCode 作为本机默认供应方。使用 `ai run` 才会创建编码会话。
### 网关和自定义注册

#### 管理设备注册项

```bash
fe-kit ai providers add my-cli --type acp --command my-agent --arg=--acp
fe-kit ai providers test my-cli
fe-kit ai providers use my-cli
fe-kit ai providers remove my-cli --dry-run
fe-kit ai providers remove my-cli
```

`add` 也可写成 `register`，`remove` 也可写成 `unregister`。两者均支持 `--dry-run`。ID 使用小写字母开头，可含小写字母、数字和连字符，最多 48 字符。不能占用内置 ID、`none` 或覆盖已有注册项。最多注册 64 项。删除当前默认项会同时清除偏好，不会卸载程序。更换配置可以先注册新 ID、测试、切换默认值，再删除旧项。

ACP 命令使用可执行文件名或绝对路径，参数用多个 `--arg` 分开传递，不经过 shell。只传入非敏感参数，命令和参数会保存到设备文件，并且可以在 JSON 清单中看到。注册不执行命令。请只注册可信程序，启动时程序有当前用户权限。

#### 直连网关

从网关管理方获取 API 根地址、准确的模型 ID 和认证方式。在终端安全设置环境变量 `TEAM_AI_KEY`。以下命令使用占位地址和模型名。

```bash
fe-kit ai providers add team --type gateway --base-url https://gateway.example.com/v1 --model coder --api-key-env TEAM_AI_KEY
fe-kit ai providers models team --json
fe-kit ai providers test team --json
fe-kit ai providers use team
fe-kit ai run "给出分页状态管理方案" --dry-run
fe-kit ai run "给出分页状态管理方案" --model coder-large
```

- `--base-url` 包含网关的版本前缀，省略末尾的具体 API 路由。要求 HTTPS，仅允许回环地址使用 HTTP。禁止 URL 用户信息、查询串和片段。不要把令牌放入路径。直连请求拒绝重定向。
- `--api-key-env` 填环境变量名，运行时发送 Bearer 凭据。无鉴权服务显式选择 `--no-auth`。注册和预览不要求密钥就绪，`ai doctor` 可离线检查默认网关的变量。仅在确定信任网关和项目时使用。
- `models` 与网关 `test` 通过 [GET /models](https://developers.openai.com/api/reference/resources/models/methods/list) 查询模型目录，超时 10 秒。目录可见不保证能调用模型。仅开放推理路由的网关可以直接指定已知模型运行。`use` 不发起网络请求。
- `ai run` 默认直连问答时调用 [POST /chat/completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)，使用非流式 JSON。仅发送预览中的提示，含任务、项目地图和所选内置工作流。项目地图可能包含文件名及技术栈。不会读取源文件正文作为提示，不提供工具，不执行验证或写文件。需查看拟议修改可用下方的补丁预览。
- `--model` 只修改本次请求，`--provider` 只覆盖本次选择。非交互模式或 `--json` 需显式传入 `--yes`。JSON 的 `mode` 为 `gateway` 时，`output` 是文本建议，`ok` 表示取得有效文本。默认问答不接受 `--verify`、`--repair`、`--review`。

#### 网关补丁预览

在可信应用的 `package.json` 所在目录运行。需要已注册的直连网关，无需安装外部 Agent。以下路径替换为项目中的实际文件。

```bash
fe-kit ai run "修复订单筛选没有重置页码" --provider team --patch --dry-run
fe-kit ai run "修复订单筛选没有重置页码" --provider team --patch
```

1. 不带 `--source` 时，CLI 在本机按项目地图、文件名和任务关键词查找源码。最多检查 128 个候选文件，返回最多 12 个范围，每段最多 60 行。`--dry-run` 只列出候选，不会请求网关。结果不完整时可手动指定范围。
2. 交互终端用空格选择、回车查看。逐段检查源码与目标网关、模型，确认后才发送一次请求。取消不发送，若只需要建议，去掉 `--patch` 和源码相关选项即可。请求包含任务、简要技术栈、内置 `fix-bug` 工作流、选中路径与片段。供应方可收到源码，调用可能产生费用。
3. 模型须返回仅含 `edits` 数组的 JSON 对象，每项包含 `file`、`before`、`after`、`reason`。最多 16 处替换，替换文本合计最多 32 KiB。原文需在全文件唯一且位于所选范围。出现越界、重叠、空替换、文件变化或格式错误时整份拒绝。可缩小或调整范围后手动重试，CLI 不会自动换模型或重试。
4. 成功时显示理由和本地生成的 diff。只预览，不执行修改、检查或回滚，不生成运行快照。JSON 中 `mode` 为 `patch`，`proposal.applied` 为 `false`。`ok` 只表示提案通过结构和范围校验，业务行为仍需验证。

**指定范围和非交互确认**

```bash
fe-kit ai run "修复订单筛选没有重置页码" --provider team --patch \
  --source src/pages/Orders.vue:10-45 --source tests/orders.spec.ts --dry-run --json

# 审阅完整 prompt 后，将占位符替换为上一步返回的 digest
fe-kit ai run "修复订单筛选没有重置页码" --provider team --patch \
  --source src/pages/Orders.vue:10-45 --source tests/orders.spec.ts \
  --approve-source "<digest>" --yes --json
```

- 行号从 1 开始，包含首尾行。省略行号选择全文。每个文件一段，最多 6 个文件，单文件上限 128 KiB，片段合计上限 32 KiB。换行按 LF 处理。只允许当前包内常见源码和测试目录中的 JS、TS、JSX、TSX、Vue、CSS、SCSS、Less 等文本文件。跳过嵌套包、链接、隐藏路径、配置、依赖和疑似敏感内容。Git 仓库按已跟踪及未忽略的新文件筛选。检测无法识别全部秘密，发送前务必检查。
- 带 `--source` 的预览会输出完整请求提示词，包含源码。避免写入公共日志。`--json` 或无交互运行必须同时提供 `--yes` 和经审阅的 `--approve-source`。摘要绑定供应方 ID、地址、模型和完整提示词，相同请求可复用，内容变化需要重新确认。不要自动把未经审阅的预览转为授权。
- 补丁模式仅支持 `fix-bug`，不能与 `--agent` 同用。默认预览不能使用 `--verify`、`--repair` 或 `--review`。当前不能新增、删除或重命名文件。

#### 授权写入与恢复

在可信 Git 工作区的前端包目录运行。保留 `--patch` 并增加 `--apply`。无需本机 OpenCode。

```bash
fe-kit ai run "修复订单筛选没有重置页码" --provider team --patch --apply \
  --source src/pages/Orders.vue:10-45 --verify auto --repair 1
```

1. **确认发送。** 核对片段、目标网关和模型。未指定 `--source` 时先交互选择。每轮都会单独询问，`--yes` 不能代为确认。实际写入不支持 `--json`、非交互终端或 `--approve-source`。可加 `--dry-run` 离线查看计划。
2. **确认写入。** 检查整份 diff 和将执行的本机命令，确认才写入。整个提案一起授权。写入前重新检查所选文件、目录、权限、Git HEAD 和当前包暂存区。单个文件以同目录临时文件替换，保留原有 LF 或 CRLF。混用换行的目标文件将被拒绝。
3. **核对验证。** `--verify auto` 沿用[自动选择检查](#验证修复与回滚)的顺序，也可指定 `--verify typecheck` 等已有脚本。省略时显示 `not run`。脚本成功为 `passed`，失败为 `failed`，中断或文件冲突可能显示 `incomplete`。脚本及其加载的改动会以当前用户权限执行，可以访问环境变量、网络和文件。仅在确认代码和项目可信时运行。
4. **决定是否修复。** 指定 `--repair 1` 至 `--repair 3` 需要同时开启脚本验证或下方的专项验收。检查返回非零退出码时，CLI 展示过滤后的诊断和更新片段。过滤可能遗漏敏感信息。确认后才发给同一网关，并再次展示新 diff 请求写入授权。不会自动扩大原文范围。每轮写入后从头验证。取消修复或耗尽次数时保留已写改动并返回失败。共享超时包含交互等待，默认 600 秒。
5. **按需恢复。** 无需额外加 `--review`。本地 `~/.fe-kit/runs/` 会保存完整文件的明文前后版本，包括所选行之外的内容，可能保留中间快照。使用最后打印的 ID 预览并恢复全部已写轮次。

```bash
fe-kit ai rollback <id> --dry-run
fe-kit ai rollback <id>
```

多文件写入不具备事务性。中途失败时核对已写文件列表和回滚命令。回滚保留任务开始时未提交的内容，只涵盖 fe-kit 实际替换的文件。验证脚本产生的其他文件和外部副作用需另行检查。HEAD、当前包暂存区或目标文件随后发生改变时，回滚会拒绝覆盖。请先人工核对并保存后续修改。

#### 用网关执行编码

```bash
fe-kit ai run "修复分页切换" --provider team --agent opencode --verify auto --repair 1 --review
```

此模式需要本机 OpenCode 和支持流式工具调用的模型。fe-kit 通过子进程环境注入本次模型配置，沿用 ACP 权限和验证流程。当前适配在 OpenCode 1.3.2 上验证。会话无法确认选中的模型时停止发送任务。若会话结束没有可见文本，将报告错误，并跳过后续验证和修复。JSON 的 `mode` 为 `acp`，`agent` 为 `opencode`，`provider` 为网关 ID。

如果已设置 `OPENCODE_CONFIG_CONTENT`，需为 JSON 对象。子进程会覆盖其中的 `provider`、`enabled_providers`、`model` 和 `small_model`。本机和项目的 OpenCode 配置仍可能生效。OpenCode 和验证脚本能访问继承的环境变量，工具及插件可能自行联网或修改配置文件。请检查 `--review` 中的实际变更。其他 ACP 程序继续使用各自的模型配置。

### 前端专项验收

在目标应用目录运行。只选择已有的测试文件，CLI 不安装依赖、不生成或覆盖测试。首次建议先看计划。

```bash
fe-kit ai accept --component tests/orders.test.tsx --browser e2e/orders.spec.ts --dry-run
fe-kit ai accept --component tests/orders.test.tsx --scenario pagination
fe-kit ai accept --browser e2e/orders.spec.ts --scenario double-submit --yes --json
fe-kit ai accept --scenario pagination
```

最后一条仅提供人工核对步骤，结果为待验证。无需配置 Provider。实际测试在本机运行，可能启动项目服务、连接网络、加载项目代码或修改测试数据。仅对可信仓库和测试环境使用。非交互运行脚本须传 `--yes`。使用 `--timeout` 限制总秒数，默认 600。

| 参数 | 支持的 package.json 脚本 | 验收范围 |
| --- | --- | --- |
| `--component <file>` | `test:component`、`test:unit` 或 `test` 的内容为 `vitest run` | 指定 Vitest 文件中的实际测试结果 |
| `--browser <file>` | `test:e2e` 或 `e2e` 的内容为 `playwright test` | 指定浏览器用例在配置项目中的执行结果 |
| `--scenario pagination` | 用例标题含独立的 `@pagination` 标记 | 第 3 页筛选、重置为第 1 页、清空筛选 |
| `--scenario double-submit` | 用例标题含独立的 `@double-submit` 标记 | 重复触发、请求计数、失败后重试 |

每层选择一个应用包内相对路径，如 `tests/orders.test.tsx`。文件名须为 `.test` 或 `.spec` 加 JS / TS 系列后缀，不能含空格或通配符。两层可同时选，省略 `--scenario` 时检查所选文件。场景标记用于筛选，实际覆盖范围取决于测试中的断言。自定义封装脚本暂不自动推断参数。

**与编码任务一起使用**

```bash
fe-kit ai run "修复筛选后仍在第 3 页" --provider team --patch --apply \
  --source src/Orders.tsx --component tests/orders.test.tsx --browser e2e/orders.spec.ts \
  --scenario pagination --verify build --repair 1

fe-kit ai run "修复重复提交" --provider qoder --browser e2e/orders.spec.ts \
  --scenario double-submit --yes --json
```

1. 编码前先运行相同的定向测试。能复现失败时可继续，缺少可用基线时停止。网关写入模式会先确认基线，不允许把验收文件选为可编辑源码。
2. 写入后先执行显式指定的 `--verify`，失败时该轮专项验收待验证。随后对照原用例重跑。两层分别记录。用例失败时可按 `--repair` 上限修复。专项用例只提供分层状态给修复流程，不自动转发用例正文、原始报告、截图或测试日志。普通 `--verify` 仍沿用原有诊断筛选，外部 ACP 工具和项目脚本有自身权限。
3. 终端输出每轮结果，JSON 从 `acceptance.rounds` 读取 `before`、`after` 或独立验收的 `current`。成功执行匹配用例才计为 `passed`。断言失败为 `failed`。没有匹配项、跳过、缺浏览器、缺少可解析的报告或改动验收文件等情况为 `pending`。验收未通过时退出码非零，预览除外。
4. `acceptance.regression` 的 `failed-to-passed` 表示原失败用例组转为通过，`already-passing` 表示原本已通过，`regressed` 表示原通过用例组出现失败，`still-failing` 表示两次都有失败。无法对照时为 `unconfirmed`。测试文件及常规根目录 Vitest、Vite、Playwright 配置发生变化时不能据此认定修复。报告无法证明未被用例覆盖的行为。

**环境与排查**

- 定向运行设置 `CI=true`，Playwright 禁用重试和更新快照。CLI 只解析本轮独立的临时 JSON 文件，单份最多 4 MiB，结束后清理。需要分析详细错误时，在本机直接运行对应测试脚本。
- 新模板将 `e2e/**` 排除在 Vitest 外。旧项目同时启用两者时，在现有 Vitest 配置中从 `vitest/config` 导入 `configDefaults`，在保留自定义排除项的基础上加入 `...configDefaults.exclude` 和 `'e2e/**'`。Playwright 配置使用 `process.env.CI` 时需要 Node 类型声明。
- 浏览器缺失时先检查 Playwright 安装及配置。确认服务指向本次工作区，建议配置 `webServer.reuseExistingServer: !process.env.CI`。避免复用旧服务或连接生产环境。

### 运行 ACP 编码任务

进入目标应用的 package.json 所在目录。无需事先运行 `ai init`。默认每次运行新建一个独立会话，处理一轮任务。显式开启失败修复时，每次修复都会新建会话。CLI 使用 [官方 TypeScript SDK](https://agentclientprotocol.github.io/typescript-sdk/) 的 ACP v1 接口完成[初始化](https://agentclientprotocol.com/protocol/initialization)、[会话建立](https://agentclientprotocol.com/protocol/session-setup)与[任务执行](https://agentclientprotocol.com/protocol/prompt-turn)。

```bash
fe-kit ai providers scan
fe-kit ai run "修复重复提交并补回归测试" --provider opencode --dry-run
fe-kit ai run "修复重复提交并补回归测试" --provider opencode --verify test
fe-kit ai run "审查当前 diff，找出兼容性风险" --skill review-diff
fe-kit ai run "添加列表筛选" --provider qoder --verify --timeout 900
```

#### 选择与预览

- `--provider` 只对本次生效，省略时沿用设备默认值。交互终端首次运行可临时选择。只识别到普通 CLI 时，需要相应的 ACP 适配器。登录由供应方自己的 CLI 管理。
- `--dry-run` 输出本次计划和提示，不启动 Agent、不执行验证、不写项目。不需要已安装的 Agent 或默认值。
- 提示包含当前任务、现场生成的项目地图和至多一个内置 Skill 的正文。默认按 `ai skills --task` 的规则匹配工作流。`--skill <id>` 可显式指定，`--skill none` 关闭正文注入。不会把本地密钥、项目源码正文或已有的自定义指引文件自动拼入提示。Agent 在执行时可自行读取项目。
- 正式运行会继承终端环境、用户目录和供应方配置，可能调用真实模型、产生费用或向供应方发送项目数据。仅对可信项目和本地程序使用。直接选择 ACP 程序时沿用它的模型设置。CLI 不配置额外 MCP，不提交变更，不做自动回滚。

#### 权限与中断

终端先确认启动。收到 ACP 权限请求时，只允许单次确认，默认拒绝。没有单次授权选项时不会授予持久权限。`--yes` 只跳过启动确认。`--json` 或无交互终端执行时需显式使用 `--yes`，并拒绝所有 ACP 权限请求。

fe-kit 不提供客户端文件或终端工具。Agent 自带的工具仍可能直接读写工作区、运行命令和访问网络，受自身配置控制。权限问答和只读工作流指引均不构成系统沙箱。需要强隔离时请在独立受限环境执行。

`--timeout` 设定首轮、修复会话和所有检查共用的秒数，默认为 600。按 Ctrl+C 或超时时，运行中的提示会收到取消通知，随后 CLI 清理子进程。失败或取消后可能已有文件改动，请检查工作区。

#### 验证、修复与回滚

`--verify` 要求项目已有 `verify` 脚本，`--verify typecheck` 等只接受 `ai analyze --json` 中的 `checks` 项。CLI 在启动前核对包管理器和脚本名，正常结束且无授权拒绝后才运行所选检查。若 package.json 在执行期间发生变化，CLI 会停止并提示人工复核。脚本及其加载的代码以本机权限运行。未指定该选项时，CLI 不追加检查，Agent 仍可按任务自行验证。

```bash
fe-kit ai run "修复分页切换" --provider opencode --verify test --yes --json
```

**自动选择检查**

加上 `--verify auto` 后，优先运行 `verify`，其次是 `check`。两者都不存在时，从下列各组选择第一个已配置的脚本，按顺序执行，首次失败即停止。

1. `format:check`
2. `lint`
3. `typecheck` 或 `type-check`
4. `test:unit` 或 `test`
5. `build`

没有可选脚本或包管理器不明时，CLI 在启动 Agent 前报错。聚合脚本可能包含 E2E、写入或其他操作。先检查脚本内容，再用 `--dry-run` 确认命令。

**有限次数的失败修复**

```bash
fe-kit ai run "修复重复提交并补测试" --provider opencode --verify auto --repair 1 --review --dry-run
fe-kit ai run "修复重复提交并补测试" --provider opencode --verify auto --repair 1 --review
```

`--repair` 需要同时指定 `--verify`、`--verify <脚本名或 auto>`，或前端专项验收文件。默认最多额外修复一次，可设置 1 到 3 次。每次检查返回非零退出码后，CLI 使用相同供应方开启新会话，带上原任务、失败命令、退出码和筛选后的诊断行。修复使用 `fix-bug` 工作流，`--skill none` 继续关闭工作流正文。随后从第一项重新检查。只读工作流 `review-diff`、`verify-change` 不允许开启修复。

诊断从失败脚本输出末尾提取，排除部分常见凭据和命令回显，最多 12 行、2000 字符，仍可能包含敏感信息。启用前应确认允许发送日志片段和产生额外模型费用。拒绝授权、超时、中断、会话失败、脚本启动失败、检测到 package.json 内容变化时均停止，不再修复。通过复验仍应核对原问题和测试覆盖。

**查看本次变更与恢复**

`--review` 需要 Git，按当前目录比较运行前后的实际文件内容，包含首次编码、修复、脚本和并发操作。成功或失败后均尝试展示差异，不会将差异作为审查请求发送给模型。若希望模型审查工作区，可单独使用 `--skill review-diff`。本地对比无法区分不同进程的写入，请避免并发编辑。

如有可恢复的变更，终端会打印回滚预览命令。JSON 模式从 `review.rollbackId` 取 ID。在同一个项目目录运行以下命令。

```bash
fe-kit ai rollback <id> --dry-run
fe-kit ai rollback <id>
```

预览仅显示反向 diff 和文件列表。正式恢复需在终端确认，非交互模式需显式指定 `--yes`。回滚将恢复记录中的原有文件及其权限位，移除本次新增的文件，保留运行前的未提交内容。回滚不改写 Git 暂存区。若检测到 HEAD 或包内暂存内容在运行中变化，不生成回滚 ID。回滚前会检查项目路径、记录完整性、HEAD、暂存内容及所有目标文件，遇到后续编辑或不安全路径时拒绝覆盖。多文件写入不具备事务性，磁盘故障或写入期间再次发生修改时可能只恢复部分文件。

- 对比范围限于 Git 跟踪和未忽略的常见前端源码、样式、JSON、YAML、Markdown 和 GraphQL 等 UTF-8 文件。点文件、部分敏感路径、链接、二进制和超过 1 MiB 的文件跳过。单次扫描限制为 2 万条路径、32 MiB 文本，超限可在更小的子包运行。差异展示最多 65536 个字符，遇到截断请结合文件列表核实。未纳入记录的文件、外部操作和空目录需另行处理。
- `~/.fe-kit/runs/<id>.json` 本地明文保存可恢复文件的前后版本，创建权限为 `0600`。源码本身可能含敏感数据。记录不会自动过期，确认无需恢复后可删除对应文件。未开启 `--review` 时不创建记录。

**结果字段**

普通模式实时显示回复和工具进度。JSON 模式输出单个结果，主要字段如下。

| 字段 | 含义 |
| --- | --- |
| `provider`、`skill` | 供应方与本次注入的 Skill |
| `sessionId`、`stopReason`、`denied` | 最后一轮会话 ID、结束原因和拒绝次数 |
| `output` | Agent 的可见文本，限制为 1 MiB |
| `changes` | 运行期间 Git 路径及前后状态，含验证脚本和并发操作产生的变化 |
| `verification`、`repairLimit`、`reviewRequested` | 检查计划、额外修复次数上限、是否请求本地审查 |
| `attempts` | 各轮会话及按执行顺序记录的 `checks`，含命令、退出码和日志末尾 |
| `check` | 最后一轮中最后执行的检查退出码和末尾 4096 个字符，未执行时为 null |
| `review` | 本地审查结果，含 `files`、`skipped`、`diff`、`truncated`、`indexChanged` 和 `rollbackId`，未生成时为 null |
| `ok`、`error` | 流程成功状态与错误。提前失败时可能只有这两个字段 |

Git 统计以当前目录为范围，包含未跟踪文件，跳过被忽略文件。已存在的改动按状态和文件元数据对比，属于近似统计。无法获取 Git 状态时返回 null。没有变更时返回空数组。输出可能包含项目路径、模型回复或验证日志，请谨慎共享。

认证失败、授权拒绝、超时、非 `end_turn` 结束或指定检查失败会返回非零退出码。`ok` 只说明会话及指定检查完成，仍需根据任务验收行为和实际 diff。
