# `themes/_dark.scss`

## 职责

- 暗色主题变量与主题图标显示规则，导出 `dark-theme` 与 `styles`。

## 契约

- 主色 HSL 分量、高亮开关和默认主题均为参数；主主题由 `style-vars.html` 输出分量变量，`main.scss` 传入 `var(--primary-color-dark-*)` 引用；只在 `enableDarkMode` 分支中调用。
- 导出：`@mixin dark-theme($primary-h, $primary-s, $primary-l, $enable-highlight)`、`@mixin styles($primary-h, $primary-s, $primary-l, $enable-highlight, $default-theme)`。
- 模块依赖：`../utils/mixins`（命名空间 `mx`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
