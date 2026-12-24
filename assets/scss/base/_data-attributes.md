# `base/_data-attributes.scss`

## 职责

- `data-*` 属性控制的字号、对齐、诗歌排版和目录编号样式。

## 契约

- 纯静态样式，按原入口位置输出。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
