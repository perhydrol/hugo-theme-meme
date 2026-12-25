# `base/_base.scss`

## 职责

- 基础排版、平滑滚动、容器默认样式和跳转到正文的焦点可见链接。
- 跳过链接 `.skip-link` 默认移出视口，获得键盘焦点后显示在页面顶部，颜色与背景使用现有主题变量，不改变未聚焦时的布局。

## 契约

- 只接收页头布局与平滑滚动开关；字号、时长、tab 尺寸和容器尺寸通过 `--font-size`、`--duration`、`--tab-size` 读取。
- 导出：`@mixin styles($header-layout-flex, $enable-smooth-scroll)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）、`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
