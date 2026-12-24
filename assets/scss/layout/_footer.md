# `layout/_footer.scss`

## 职责

- 页脚布局、图标着色与心跳动画。

## 契约

- 接收动画开关和可空图标颜色；未配置颜色时不输出 `fill` 规则。
- 导出：`@mixin styles($icon-animation, $icon-color: null)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
