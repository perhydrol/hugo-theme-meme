# `components/_theme-switcher.scss`

## 职责

- 主题切换按钮在弹性/居中页头下的位置与颜色。

## 契约

- 接收动画时长和页头模式。
- 导出：`@mixin styles($duration, $header-layout-flex)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
