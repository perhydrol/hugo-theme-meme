# `layout/_footer.scss`

## 职责

- 页脚布局、图标着色与心跳动画。

## 契约

- 只接收动画开关；图标颜色读取 `--icon-color`（默认由变量块提供 `currentColor`）。
- 导出：`@mixin styles($icon-animation)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
