# `third-party/_busuanzi.scss`

## 职责

- 不蒜子站点访问统计的字号与图标间距。

## 契约

- 纯静态样式。
- 导出：`@mixin styles()`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
