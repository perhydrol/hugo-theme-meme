# `components/_back-to-top.scss`

## 职责

- 返回顶部按钮定位与自动隐藏变体。

## 契约

- 由 `enableBackToTopAutoHide` 参数切换底部定位。
- 导出：`@mixin styles($enable-back-to-top-auto-hide)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
