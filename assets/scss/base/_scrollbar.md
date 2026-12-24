# `base/_scrollbar.scss`

## 职责

- 可选滚动条配色与滑块状态。

## 契约

- 依赖 `utils/functions` 的 `alpha` 函数，由 `customizeScrollbar` 分支调用。
- 导出：`@mixin styles()`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
