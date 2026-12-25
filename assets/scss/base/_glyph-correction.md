# `base/_glyph-correction.scss`

## 职责

- 中文标点字形修正的 `@font-face`。

## 契约

- 字体地址仍由 `$base-rel-url` 编译期参数拼接（与样式参数变量块分离），子路径与多语言构建各自使用入口计算的相对路径。
- 导出：`@mixin styles($base-rel-url)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
