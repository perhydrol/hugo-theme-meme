# `components/_nav-toggle.scss`

## 职责

- 移动端导航切换按钮、汉堡动画和遮罩。

## 契约

- 不接收样式参数；动画时长与页头背景读取 `--duration`、`--header-background`，由页头弹性布局与导航开关共同决定是否调用。
- 导出：`@mixin styles()`。
- 模块依赖：`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
