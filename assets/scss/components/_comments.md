# `components/_comments.scss`

## 职责

- 评论加载按钮样式与悬停颜色。

## 契约

- 接收主题动画时长。
- 导出：`@mixin styles($duration)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
