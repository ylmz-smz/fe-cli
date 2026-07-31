# Changelog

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
