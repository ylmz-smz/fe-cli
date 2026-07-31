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

交互模式不会展示全部 Skills，只展示当前技术栈推荐项。

| 技术栈 | 默认推荐 |
|--------|----------|
| React | `design-taste-frontend`、`frontend-patterns` |
| Next.js | `design-taste-frontend`、`frontend-patterns` |
| Vue | `design-taste-frontend`、`vue-best-practices` |
| Vue + Vue Router | 追加 `vue-router-best-practices` |
| Vue + Pinia | 追加 `vue-pinia-best-practices` |
| Nuxt（enhance） | `design-taste-frontend`、`vue-best-practices` |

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
| Cursor | `.cursor/rules/*.mdc` | 通过 Rules 生效 | `.cursor/mcp.json` |
| Claude Code | `.claude/rules/*.md` | `.claude/skills/<id>/` | `.mcp.json` |
| VS Code + Copilot | `.github/copilot-instructions.md` | 通过 Instructions 生效 | `.vscode/mcp.json` |
| CodeBuddy CN | `.codebuddy/rules/*.mdc` | 通过 Rules 生效 | `.mcp.json` |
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
