# `layout/_header.scss`

## 职责

- 页头布局、品牌、固定页头高度和自动隐藏规则。

## 契约

- 只接收页头布局、自动隐藏与品牌 SVG 开关；字号、时长、宽度、背景和品牌样式通过 `--font-size`、`--duration`、`--post-width`、`--list-width`、`--header-background`、`--site-brand-*` 读取。
- 两种页头布局都在底部输出 1px `--color-detail` 发丝线，与参考刊物的顶栏分隔线一致。
- `--header-height` 初始值由 `style-config.html` 计算后写入变量块，`assets/ts/header.ts` 运行时仍会覆盖测量值；本模块只引用该变量。
- 导出：`@mixin styles($header-layout-flex, $enable-header-auto-hide, $site-brand-svg)`。
- 模块依赖：`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
