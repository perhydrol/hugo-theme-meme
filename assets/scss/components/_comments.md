# `components/_comments.scss`

## 职责

- 评论加载按钮、第三方延迟加载按钮及失败重试/状态提示样式。

## 契约

- 不接收样式参数，动画时长读取 `--duration`。
- 导出：`@mixin styles()`。
- 覆盖 `.load-comments`、`.third-party-deferred`、`.third-party-load-button`、`.third-party-status`、`.third-party-retry`，供评论加载器与延迟第三方模块共用。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在评论或 `lazyLoadThirdParty` 开启时于原输出位置显式调用；模块本身不在加载时输出 CSS。
