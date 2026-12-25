# `components/_highlight.scss`

## 职责

- 代码高亮、行号、行内代码背景与最大高度限制。

## 契约

- 只接收溢出高度开关；最大高度读取 `--max-height`，颜色使用主题 CSS 变量。
- 导出：`@mixin styles($enable-overflow-y)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
