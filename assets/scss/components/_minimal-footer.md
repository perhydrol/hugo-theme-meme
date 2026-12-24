# `components/_minimal-footer.scss`

## 职责

- 文章简约页脚标签、分类与链接颜色。

## 契约

- 纯静态样式。
- 导出：`@mixin styles()`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
