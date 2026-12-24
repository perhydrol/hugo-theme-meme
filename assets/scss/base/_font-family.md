# `base/_font-family.scss`

## 职责

- 按配置为各区域输出字体族选择器。

## 契约

- 所有字体族以可空参数传入；未配置的字体族不输出对应规则，保持原 `with` 语义。
- 导出：`@mixin styles($site-brand: null, $menu: null, $title: null, $headings: null, $code: null, $quote: null, $toc: null, $caption: null, $footer: null, $body: null)`。
- 模块依赖：无外部模块依赖。
- 由 `assets/scss/main.scss` 在原输出位置显式调用；模块本身不在加载时输出 CSS。
