# `assets/scss/custom/_custom.scss`

## 职责

- 站点级样式覆盖入口。站点创建自己的 `assets/scss/custom/_custom.scss` 后，Hugo `resources.Get` 优先解析站点资源，否则回退到主题内的空文件。
- 入口把该文件内容追加到 `assets/scss/main.scss` 渲染结果末尾，再参与统一的压缩、指纹和 SRI 流程；不引入单独的构建步骤。

## 契约

- 内容必须最后出现，以保留覆盖主题规则的原有级联位置。
- 可直接写纯 CSS，也可使用迁移前主题暴露的全局配置变量与辅助定义：
  - 变量：`$fontSize`、`$tabSize`、`$lineHeight`、`$postWidth`、`$listWidth`、`$duration`、`$maxWidth`、`$baseRelURL` 以及各功能分支中生成的主题/布局变量。
  - 函数：`alpha($color, $opacity)`、`str-replace(...)`、`strip-unit(...)`。
  - 混入：`blur`、`tabSize`、`defineColorHSL(...)`、`light-theme`，暗色模式开启时还有 `dark-theme`。
- 文件内禁止出现 `@use`、`@forward`、`@import`：它不是独立模块，而是入口末尾的兼容片段；`@use` 或 `@forward` 因不在文件顶部会直接报错，`@import` 既会触发 Sass 已弃用警告，也可能因追加位置无法解析目标而构建失败。
- 修改覆盖文件后增量构建会重新生成带新指纹的 CSS。

## 迁移示例

纯 CSS 不需要迁移：

```scss
.site-banner {
  border: 1px solid #123456;
}
```

历史变量、函数和混入写法仍然有效：

```scss
.custom-callout {
  font-size: $fontSize;
  line-height: $lineHeight;
  max-width: $maxWidth;
  color: alpha(var(--color-primary), 0.5);
  @include blur;
  @include tabSize;
}
```

新样式优先使用主题的 CSS 自定义属性（如 `var(--color-primary)`）和普通 CSS，减少对内部 Sass 变量的依赖。

## 已知限制

- 条件关闭的功能对应的变量在该次构建中仍未定义，与原行为一致。
- 不提供对主题模块命名空间的访问（例如 `fn.alpha`）；需要迁移到模块时应把代码放到站点自己的资源流程中，而不是写入本文件。
- 与追加顺序相关的选择器优先级规则不变；覆盖片段中的规则位于所有主题规则之后。
