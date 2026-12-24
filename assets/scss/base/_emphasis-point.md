# `base/_emphasis-point.scss`

## 职责

- 强调点（emphasis point）文本样式。

## 契约

- 纯静态样式，由 `enableEmphasisPoint` 分支调用。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
