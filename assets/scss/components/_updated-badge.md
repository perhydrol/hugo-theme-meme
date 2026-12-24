# `components/_updated-badge.scss`

## 职责

- 文章更新徽章容器和左右底色。

## 契约

- 纯静态样式，使用 `alpha` 淡化主色。
- 导出：`@mixin styles()`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
