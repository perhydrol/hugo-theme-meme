# `pages/_home-poetry.scss`

## 职责

- poetry 首页文案与底部链接布局。

## 契约

- 接收 `$home-links-padding` 控制链接内边距。
- 导出：`@mixin styles($home-links-padding)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
