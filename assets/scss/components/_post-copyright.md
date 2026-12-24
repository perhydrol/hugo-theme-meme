# `components/_post-copyright.scss`

## 职责

- 文章版权声明区的背景、边框与行高。

## 契约

- 纯静态样式，使用 `alpha` 生成半透明颜色。
- 导出：`@mixin styles()`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
