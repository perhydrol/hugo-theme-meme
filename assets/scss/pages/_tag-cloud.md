# `pages/_tag-cloud.scss`

## 职责

- 标签云页面的居中与标签间距。

## 契约

- 纯静态样式。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
