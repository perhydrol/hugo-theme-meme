# `utils/_functions.scss`

## 职责

- 可复用函数 `alpha`、`str-replace`、`strip-unit`。

## 契约

- 返回拼装 CSS 变量分量的 `hsla()`；`strip-unit` 使用 `math.div`，字符串与类型判断分别使用 `sass:string`、`sass:meta`。
- 导出：`@function alpha($color, $opacity)`、`@function str-replace($string, $search, $replace: '')`、`@function strip-unit($number)`。
- 模块依赖：`sass:math`、`sass:meta`、`sass:string`。
- 由其他样式模块或入口通过 `@use` 命名空间调用；模块不在加载时输出 CSS。
