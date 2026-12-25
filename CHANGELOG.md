# Changelog

## 1.9.0

本次合并发布 v1.7 至 v1.9 的功能。直连网关默认仍只提供文本建议，已有 ACP 编码流程保持兼容。

### 网关补丁与授权写入

- 使用 `fe-kit ai run --patch` 选择源码片段，确认发送内容后预览经过校验的差异。使用 `--dry-run` 可先在本机查看候选片段。
- 在可信 Git 项目中加上 `--apply`，逐轮确认发送与写入。可用 `--verify auto --repair 1` 执行项目检查并在失败后尝试一次修复。
- 使用 `fe-kit ai rollback <id> --dry-run` 预览恢复范围。回滚前会检查 Git 状态和后续文件改动。

### 前端专项验收

- 新增 `fe-kit ai accept`，可以在本地运行已有的 Vitest 组件测试与 Playwright 页面交互测试，支持分页和防重复提交场景。
- ACP 和授权网关任务可以比较修改前后同一组用例的结果。缺少环境、未匹配用例或用例发生变化时，报告会标记为待验证。
- 生成项目分别收集组件与浏览器用例，补齐 Playwright 所需的 Node 类型，并为 Vite 验收服务固定监听地址与端口。

## 1.6.0

### 修复

- 修复 React 与 Vue 的 Webpack、Rspack 构建配置在 ESLint 中的 CommonJS 识别问题，启用 Rspack 的 CSS 支持，并修复 Next.js 首页测试对标题标签结构的依赖。

### Minor Changes

- c9980f4: 新增 fe-kit ai run 单轮 ACP 编码任务，支持项目上下文和 Skill 注入、流式回复、逐次授权、超时取消、Git 变更统计与可选脚本验证。
- c9980f4: 为 fe-kit ai run 增加可选的自动验证、有限次数的失败修复和本地差异审查。使用 fe-kit ai rollback 可预览并恢复该次审查记录中的文件，遇到后续编辑或暂存区冲突时停止。
- c9980f4: 新增前端项目上下文预览、刷新和过期检查。根据实际目录与依赖定位入口和参考文件，提供五个可选的前端工作流及本地任务推荐。
- c9980f4: 支持关闭 AI 配置、为已有项目单独接入 AI、检查项目约定和诊断配置。增加本机 ACP 供应方发现、握手和默认选择，保护已有规则与工程配置。
- c9980f4: 新增设备级自定义 ACP 与 OpenAI 兼容网关注册、模型查询及凭据检查。ai run 支持直连文本建议、单次切换模型，或通过本机 OpenCode 使用注册网关完成编码、验证和修复。

## 0.0.13 - Unreleased

### Added

- ProjectProfile v2、能力矩阵、Preset、`none` 路由/状态和 `init --dry-run`。
- React、Vue、Next 的真实测试、统一 `verify`、CI 与生成项目契约测试。
- MCP 权限元数据、固定包版本和写入前预检。

### Changed

- Qoder 继续作为默认工具，Rules、Skills、MCP 按工具原生目录增量写入。
- `init` 使用统一确认摘要，并提供安装失败恢复命令。
- init/enhance 共用质量工具生成器。

### Removed

- 不会进入发布包的冗余 Skills 与缓存文件。
- 复制生产检测逻辑的 smoke 脚本。
- 未被编辑器读取的 `.fe-kit/rules` 新项目副本。
- `deepmerge` 依赖及与客户端原生能力重复的 Filesystem、Sequential Thinking MCP。

发布与迁移检查见 [0.0.13 迁移说明](docs/migration-0.0.13.md)。
