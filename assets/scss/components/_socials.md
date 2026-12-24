# `components/_socials.scss`

## 职责

- 社交图标列表的圆形背景、间距和悬停切换。

## 契约

- 接收主题动画时长。
- 导出：`@mixin styles($duration)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
