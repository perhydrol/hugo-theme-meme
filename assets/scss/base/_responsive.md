# `base/_responsive.scss`

## 职责

- 响应式断点内的主容器、返回顶部、导航、动画和搜索规则。

## 契约

- 接收 `$max-width`、顶部行为、页头布局、导航开关、时长、搜索开关和可空导航高度；`grid-column: 1 / -1` 作为合法斜杠保持原样。
- 导出：`@mixin styles($max-width, $display-back-to-top-on-mobile, $header-layout-flex, $enable-nav-toggle, $duration, $enable-search, $nav-height: null)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
