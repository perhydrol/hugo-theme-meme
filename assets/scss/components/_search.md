# `components/_search.scss`

## 职责

- 搜索框外观、焦点展开、运行中旋转动画与响应式展开规则。

## 契约

- 不接收样式参数，动画时长读取 `--duration`；只在搜索功能开启时由入口调用。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
