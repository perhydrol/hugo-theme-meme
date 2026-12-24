# `base/_base.scss`

## 职责

- 基础排版、平滑滚动和容器默认样式。

## 契约

- 接收字号、时长、弹性页头、平滑滚动和 tab 尺寸；按参数条件输出，不读取全局状态。
- 导出：`@mixin styles($font-size, $duration, $header-layout-flex, $enable-smooth-scroll, $tab-size)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）、`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
