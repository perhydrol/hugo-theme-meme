# `base/_supports.scss`

## 职责

- 不支援 `backdrop-filter` 时的页头背景回退。

## 契约

- 根据弹性页头参数条件输出，保持特性查询顺序。
- 导出：`@mixin styles($header-layout-flex)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
