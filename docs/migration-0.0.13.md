# fe-kit-cli 0.0.13 迁移说明

## 兼容范围

- 现有 CLI 参数保持有效，新参数均为可选。
- `.fe-kit/project.json` v1 继续读取，并在内存中迁移到 ProjectProfile v2。
- `enhance` 继续保留已保存的工具、Skills、MCP 和用户自定义 JSON。
- Qoder 仍是新项目及无历史配置项目的默认工具。

## 行为变化

### Rules

新项目不再生成 `.fe-kit/rules/`，编辑器实际读取的目录成为唯一输出，例如：

- Qoder：`.qoder/rules/`
- Cursor：`.cursor/rules/`
- Claude Code：`.claude/rules/`
- Copilot：`.github/copilot-instructions.md` 与 `.github/instructions/`

升级不会删除已有 `.fe-kit/rules/`。确认团队没有自定义读取逻辑后可自行删除该旧目录。

### MCP

- 默认不启用 MCP。
- Context7 固定为 `@upstash/context7-mcp@3.2.5`。
- Exa Search 固定为 `exa-mcp-server@3.2.1`。
- Filesystem 与 Sequential Thinking 因 AI 客户端已有同类能力而移除。
- Exa 必须在执行 `fe-kit` 前设置 `EXA_API_KEY`；密钥不会写入项目配置。
- 同名 MCP 配置已存在时保留用户值，不再覆盖。

### Skills

`eval-harness`、`frontend-design`、`ui-ux-pro-max`、`using-superpowers` 和 `verification-loop` 已从源码与发布包移除。已有项目中的副本不会被自动删除。

## 建议升级步骤

```bash
pnpm update -g fe-kit-cli
cd existing-project
fe-kit enhance
pnpm verify
```

升级前提交或备份现有配置。若 MCP 预检失败，按提示补齐命令、环境变量或目录权限后重试。

## 发布验收

维护者发布前执行：

```bash
pnpm install --frozen-lockfile
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
HUSKY=0 npm pack --dry-run --json
```
