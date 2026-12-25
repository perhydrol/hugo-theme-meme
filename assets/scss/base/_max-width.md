# `base/_max-width.scss`

## 职责

- 最大宽度计算模块，导出 `value($font-size, $greater-width)`。

## 契约

- 保留给站点自定义覆盖中的历史 `$maxWidth` 兼容计算；运行时 `--max-width` 与响应式断点已由 `style-config.html` / `style-vars.html` 计算。
- 导出：`@function value($font-size, $greater-width)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在响应式输出前调用 `value()` 并写入 `--max-width`；模块不在加载时输出 CSS。
