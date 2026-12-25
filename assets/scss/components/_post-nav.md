# `components/_post-nav.scss`

## 职责

- 上一篇/下一篇导航的边框、间距和宽度限制。

## 契约

- 纯静态样式；顶部分隔线使用 `--color-detail` 发丝线。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
