# `layout/_menu.scss`

## 职责

- 导航菜单在居中与弹性页头下的样式。

## 契约

- 按弹性页头参数切换布局，不读取全局变量。
- 导出：`@mixin styles($header-layout-flex)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
