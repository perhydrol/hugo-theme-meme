# `assets/scss/main.scss`

## 职责

- 作为 Hugo 渲染的主题样式入口：样式参数值由 `layouts/partials/utils/style-vars.html` 输出为独立的前置 `:root` CSS 自定义属性块，本文件只保留主题规则、功能开关编译分支和少量站点路径值。
- `layouts/partials/style.html` 先由 `style-config.html` 规范化数值并生成变量块，再把变量块与压缩后的 SCSS 主题样式用 `resources.Concat` 合并为一个最终 CSS，随后统一执行可选指纹与 SRI。
- 在文件顶部集中声明带命名空间的 `@use`，模块加载阶段不输出 CSS；所有主题样式都通过模块导出的 `styles` 混入按原顺序调用，保持亮暗主题、搜索开关、最大宽度、响应式规则和第三方样式的级联顺序。

## 站点参数与 CSS 自定义属性契约

- 站点样式参数统一输出到最终 CSS 开头的 `:root{...}` 变量块，模块通过 `var()` 读取，不再作为 Sass 编译期值传入：
  - 排版与尺寸：`--font-size`、`--tab-size`、`--line-height`、`--post-width`、`--list-width`、`--max-height`、`--max-width`、`--header-height`。
  - 动画与主题：`--duration`、`--primary-color-light-h/s/l`、`--primary-color-dark-h/s/l`。
  - 字体与资源：`--font-family-*`、`--header-background`、`--icon-color`、`--site-brand-svg-width/height/fill` 或 `--site-brand-font-size/color`、`--nav-height`、`--home-links-padding`、`--home-poster`、`--fof-poster`。
- `style-config.html` 是字号、行高、宽度、时长、默认值、最大宽度和页头高度的唯一计算来源；`style-vars.html` 只负责按特征开关选择输出哪些变量并进行 CSS 序列化。`assets/scss/base/_max-width.scss` 保留给站点自定义覆盖的 `$maxWidth` 兼容计算使用。
- `--header-height` 的初始值由 `style-config.html` 按品牌高度与菜单高度计算并在 `style.html` 中写入变量块；`assets/ts/header.ts` 在浏览器测量后仍会以内联 `--header-height` 覆盖初始值。
- 主题主色的 HSL 分量由变量块提供；`themes/_light.scss` 与 `themes/_dark.scss` 通过 `var(--primary-color-light-*)` / `var(--primary-color-dark-*)` 生成 `--color-primary` 及其分量变量。站点自定义覆盖仍可修改这些变量。

## 编译期分支与例外

- 功能开关与模式分支继续由 Go 模板在编译期决定是否输出规则或选择选择器：例如 `enableDarkMode`、`headerLayout`、`enableNavToggle`、`enableCopy`、`enableComments`、`search`、`homeLayout`、`defaultTheme` 等，关闭功能时不输出对应模块规则。
- 响应式断点 `@media (max-width: ...)` 不能使用 CSS 自定义属性，仍由 `style-config.html` 计算 `maxWidth` 后注入 `$responsiveMaxWidth`；因此仅为该断点值的变化会让 SCSS 重新编译，其余样式参数变化只重写变量块。
- 字体 `glyph-correction.woff2` 的 `@font-face src` 仍由 `$baseRelURL` 编译期拼接；仅开启 `enableChinesePunctuationGlyphCorrection` 时输出对应字体与首字下沉修正。
- `assets/scss/base/_font-family.scss` 的字体族规则改为始终输出并以 `var(--font-family-*, inherit)` 回退；未配置字体族时与原先不指定字体族的效果一致。

## 用户覆盖入口

- 站点覆盖文件 `assets/scss/custom/_custom.scss` 由 `resources.Get` 读取；只有内容非空时才在入口末尾输出历史 Sass 变量、函数、混入和该文件内容，空的 `_custom.scss` 不会把站点样式参数带回主题编译输入。
- 兼容层保留 `$fontSize`、`$tabSize`、`$lineHeight`、`$postWidth`、`$listWidth`、`$duration`、`$maxHeight`、`$maxWidth`、`$baseRelURL`、条件生成的 `$primaryColor*`、`$headerBackground`、`$siteBrand*`、`$iconColor`、`$homePoster`、`$fofPoster` 等历史变量，以及 `alpha()`、`str-replace()`、`strip-unit()`、`blur`、`tabSize`、`defineColorHSL`、`light-theme`、`dark-theme`。
- 站点覆盖既可继续使用历史 Sass 变量，也可以直接覆盖 `:root { --font-size: ...; }` 等 CSS 自定义属性；由于覆盖片段位于最终 CSS 末尾，同选择器变量会覆盖前置变量块。
- 站点覆盖变更会触发正常指纹重建；多语言构建按语言独立渲染变量块与主题资源，不共享可变 Sass 状态。

## 已知限制

- `_custom.scss` 不是独立 Sass 模块，不能包含 `@use`、`@forward` 或 `@import` 指令。
- 条件关闭的功能对应的历史 Sass 变量在该次构建中仍未定义，与原行为一致。
- 覆盖 `--max-width` 会影响 `nav-toggle.ts` 的媒体查询监听值，但 CSS 的 `@media` 断点仍是编译期值；需同时调整 `fontSize`、`postWidth` 或 `listWidth` 才会改变实际断点。
- `assets/scss` 模块使用 Dart Sass 2.3.0 验证；维护者工具链与 CI 固定同一版本，后续新版本需另行评估。
