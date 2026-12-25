# `base/_responsive.scss`

## 职责

- 响应式断点内的主容器、返回顶部、导航、动画和搜索规则。

## 契约

- 接收编译期断点 `$max-width` 与功能开关；时长、导航高度读取 `--duration`、`--nav-height`，`grid-column: 1 / -1` 作为合法斜杠保持原样。
- 断点内把 `html, body` 的字号乘以 `0.894736842`：默认桌面 19px 时得到参考站点的移动字号 17px，其他 `--font-size` 覆盖保持同一比例。
- 导出：`@mixin styles($max-width, $display-back-to-top-on-mobile, $header-layout-flex, $enable-nav-toggle, $enable-search)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
