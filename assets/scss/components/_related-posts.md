# `components/_related-posts.scss`

## 职责

- 相关文章列表的边框、标题、图标与链接行高。

## 契约

- 纯静态样式；外框使用 `--color-detail` 发丝线。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
