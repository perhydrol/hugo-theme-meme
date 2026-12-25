# `components/_post-meta.scss`

## 职责

- 文章元信息行及首页元信息间距。

## 契约

- 纯静态样式；元信息使用 14px（`0.7368em`）与 1.4286 行高，与参考站点的元信息/图注字号一致。
- 导出：`@mixin styles()`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
