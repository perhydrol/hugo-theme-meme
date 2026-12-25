# `layout/_single.scss`

## 职责

- 文章页正文、首字下沉、目录、脚注、表格、代码块和复制按钮。

## 契约

- 只接收锚点、脚注、溢出与复制功能开关；字号、行高、时长、宽度和最大高度读取 `--font-size`、`--line-height`、`--duration`、`--post-width`、`--max-height`，首字下沉、行内代码间距和锚点过渡使用 `calc()` 基于这些变量计算。
- 文章头部左对齐：标题沿用基础 h1 40px 字号，行高 1.1、上边距 `0.378em`；副标题 1em / 1.4737 行高 / 400，颜色 `--color-contrast-medium`，上边距 `0.2105em`；单篇元信息行左对齐。
- `.post-body` 默认使用 `font-weight: 400`，与头部间距 32px（`1.6842em`）；正文链接为强调色且默认无下划线，悬停显示下划线。段落底部间距 20px（`1.0526em`）并使用 `--line-height`。图片不加边框。
- `blockquote` 使用 `--color-contrast-high` 前景色、`font-weight: 400`、4px 主色左边线及 20px 外间距与左内边距，内部链接沿用正文强调色规则。
- 图注 `.caption` 使用 14px / 20px、`--color-contrast-medium`、70% 宽度加两侧 15% 内边距，并通过负上边距与图片保持 8px 视觉间隔。
- 导出：`@mixin styles($enable-anchor-auto-hide, $footnote-return-link-icon, $enable-overflow-y, $enable-copy, $enable-copy-auto-hide)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
