# `utils/_mixins.scss`

## 职责

- 可复用混入 `defineColorHSL`、`blur`、`tabSize`。

## 契约

- `tabSize` 接收显式字号尺寸参数；`defineColorHSL` 使用 `sass:string` 的 `unquote`，不再使用全局内置函数。
- 导出：`@mixin defineColorHSL($color, $hue, $saturation, $lightness)`、`@mixin blur`、`@mixin tabSize($size)`。
- 模块依赖：`sass:string`。
- 由组件、主题和布局模块通过 `@use` 命名空间调用；模块不在加载时输出 CSS。
