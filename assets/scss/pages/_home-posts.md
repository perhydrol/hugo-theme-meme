# `pages/_home-posts.scss`

## 职责

- posts 首页文章摘要、阅读更多与分页布局。

## 契约

- 摘要行高读取 `--line-height`，与正文行高保持一致。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
