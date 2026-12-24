# `components/_multilingual.scss`

## 职责

- 语言切换器及其下拉列表在两种页头模式下的布局。

## 契约

- 按弹性页头参数切换，不依赖全局变量。
- 导出：`@mixin styles($header-layout-flex)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
