# `base/_font-family.scss`

## 职责

- 按配置为各区域输出字体族选择器。

## 契约

- 各区域始终输出字体族规则，值读取 `var(--font-family-*, inherit)`；未定义变量的区域继承父级字体，等价于原先不输出规则。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
