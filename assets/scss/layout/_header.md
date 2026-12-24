# `layout/_header.scss`

## 职责

- 页头布局、品牌、固定页头高度和自动隐藏规则。

## 契约

- 接收字号、时长、宽度、页头模式、背景、品牌 SVG/文字参数；页头高度由 `math.max()` 在编译期计算，避免 `calc()` 插值。
- 导出：`@mixin styles($font-size, $duration, $post-width, $list-width, $header-layout-flex, $enable-header-auto-hide, $header-background: null, $site-brand-svg: false, $site-brand-svg-width: null, $site-brand-svg-height: null, $site-brand-svg-fill: null, $site-brand-font-size: null, $site-brand-font-color: null)`。
- 模块依赖：`sass:math`、`../utils/functions`（命名空间 `fn`）、`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
