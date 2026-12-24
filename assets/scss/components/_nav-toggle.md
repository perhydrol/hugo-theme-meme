# `components/_nav-toggle.scss`

## 职责

- 移动端导航切换按钮、汉堡动画和遮罩。

## 契约

- 接收动画时长和页头背景；由页头弹性布局与导航开关共同决定是否调用。
- 导出：`@mixin styles($duration, $header-background: null)`。
- 模块依赖：`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
