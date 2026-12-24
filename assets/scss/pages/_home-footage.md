# `pages/_home-footage.scss`

## 职责

- footage 首页背景、主视觉、链接和视频样式。

## 契约

- 背景图地址由 `$home-poster` 参数传入。
- 导出：`@mixin styles($home-poster)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
