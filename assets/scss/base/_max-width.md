# `base/_max-width.scss`

## 职责

- 最大宽度计算模块，导出 `value($font-size, $greater-width)`。

## 契约

- 内部调用 `fn.strip-unit` 去单位并加 5，入口用它生成 `--max-width` 和响应式断点。
- 导出：`@function value($font-size, $greater-width)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在响应式输出前调用 `value()` 并写入 `--max-width`；模块不在加载时输出 CSS。
