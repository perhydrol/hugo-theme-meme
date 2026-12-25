# `components/_post-share.scss`

## 职责

- 分享区文案、按钮布局、各平台图标悬停颜色、二维码悬停与 Fediverse 表单样式。

## 契约

- 只接收三个分享开关参数；动画时长读取 `--duration`，仅按开关输出对应条件块。
- 导出：`@mixin styles($display-share-on-text, $share-via-qr-code, $share-on-fediverse)`。
- 模块依赖：`../utils/functions`（命名空间 `fn`）。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
