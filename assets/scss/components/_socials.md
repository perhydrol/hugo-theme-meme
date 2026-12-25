# `components/_socials.scss`

## 职责

- 社交图标列表的圆形背景、间距和悬停切换。

## 契约

- 不接收样式参数，动画时长读取 `--duration`。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
