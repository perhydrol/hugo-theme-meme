# `layout/_single.scss`

## 职责

- 文章页正文、首字下沉、目录、脚注、表格、代码块和复制按钮。

## 契约

- 只接收锚点、脚注、溢出与复制功能开关；字号、行高、时长、宽度和最大高度读取 `--font-size`、`--line-height`、`--duration`、`--post-width`、`--max-height`，首字下沉、行内代码间距和锚点过渡使用 `calc()` 基于这些变量计算。
- `.post-body` 默认使用 `font-weight: 500`，`blockquote` 使用 `--color-contrast-high` 前景色、`font-weight: 400` 和内部链接高对比色并保留主色悬停。
- 导出：`@mixin styles($enable-anchor-auto-hide, $footnote-return-link-icon, $enable-overflow-y, $enable-copy, $enable-copy-auto-hide)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
