# `base/_indent.scss`

## 职责

- 段落缩进模式的排版规则。

## 契约

- 纯静态样式，由 `enableParagraphIndent` 分支调用。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
