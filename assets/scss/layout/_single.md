# `layout/_single.scss`

## 职责

- 文章页正文、首字下沉、目录、脚注、表格、代码块和复制按钮。

## 契约

- 接收字号、行高、时长、文章宽度、锚点/脚注/溢出/复制开关；四处算术除法改用 `math.div`，保留复制按钮内边距双值结构。
- 导出：`@mixin styles($font-size, $line-height, $duration, $post-width, $enable-anchor-auto-hide, $footnote-return-link-icon, $enable-overflow-y, $max-height, $enable-copy, $enable-copy-auto-hide)`。
- 模块依赖：`sass:math`、`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
