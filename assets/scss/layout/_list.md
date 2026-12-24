# `layout/_list.scss`

## 职责

- 列表页容器、日期位置变体和列表标记。

## 契约

- 接收字号、时长、列表宽度和可空日期位置；两个三等分尺寸使用 `math.div` 保持宽高相等。
- 导出：`@mixin styles($font-size, $duration, $list-width, $list-date-position: null)`。
- 模块依赖：`sass:math`。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
