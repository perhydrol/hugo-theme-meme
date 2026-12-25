# `layout/_list.scss`

## 职责

- 列表页容器、日期位置变体和列表标记。

## 契约

- 只接收可空日期位置；列表宽度、字号和时长通过 `--list-width`、`--font-size`、`--duration` 读取，两个三等分标记尺寸使用 CSS `calc(var(--font-size) / 3)`。
- 导出：`@mixin styles($list-date-position: null)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
