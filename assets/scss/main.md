# `assets/scss/main.scss`

## 职责

- 作为 Hugo 渲染的样式入口：先由 Go 模板按语言和站点参数生成配置值与条件分支，再交给 Dart Sass 2.3.0 编译为压缩 CSS。
- 在文件顶部集中声明带命名空间的 `@use`，模块加载阶段不输出 CSS；所有主题样式都通过模块导出的 `styles` 混入按原顺序调用，保持亮暗主题、搜索开关、最大宽度、响应式规则和第三方样式的级联顺序。
- 继续由 `layouts/partials/style.html` 负责按语言路径输出、压缩、可选指纹与 SRI，不改变 Hugo 构建链路。

## 配置与模块契约

- Go 模板求值仍沿用原有 `.Site.Params` 参数和默认值，生成历史配置变量（例如 `$fontSize`、`$duration`、`$headerLayoutFlex`）。这些值在调用点作为显式参数传给各模块混入，模块内部不读取外部全局变量。
- 仅在功能开启时定义的变量（如 `$primaryColorDarkH*`、`$headerBackground`、`$navHeight`、`$iconColor`、字体族）只在其条件分支内传给对应模块，避免关闭功能时访问未定义值。
- `base/_max-width.scss` 提供纯函数 `value($font-size, $greater-width)`；入口保留 `$greaterWidth` 与 `$maxWidth` 的计算和 `:root --max-width` 输出，再传给响应式模块。
- `assets/scss/layout/_header.scss` 在编译期用 `math.max()` 化简 `--header-height`，不再在 `calc()` 内写插值；最终数值与原响应式计算一致。
- 不保留任何 `@import` 或全局内置函数调用；Dart Sass 2.3.0 构建不产生弃用警告。

## 用户覆盖入口

- 站点覆盖文件 `assets/scss/custom/_custom.scss` 由 `resources.Get` 读取并以原始文本追加到入口末尾，替代原来的 `@import "custom/custom"`。它仍位于所有主题规则之后，因此可继续覆盖主题样式，同时项目源码中不再出现已弃用的 `@import`。
- 追加前入口定义一组历史兼容全局：`$fontSize` 等配置变量、`alpha()`、`str-replace()`、`strip-unit()`、`defineColorHSL`、`blur`、`tabSize`、`light-theme`，以及暗色开启时的 `dark-theme`。完整迁移示例与限制见 [`custom/_custom.md`](custom/_custom.md)。
- 站点覆盖变更会触发正常指纹重建；多语言构建按语言独立渲染入口，不共享可变 Sass 状态。

## 已知限制

- `_custom.scss` 不是独立 Sass 模块，不能包含 `@use`、`@forward` 或 `@import` 指令。
- 通过条件分支产生的历史变量（如 `$primaryColorDarkH`、`$iconColor`、`$homePoster`）只在对应功能开启时可用，这与迁移前行为一致。
- 入口中的临时值（字体修正前缀、首页与 404 poster）只使用 Go 模板局部变量，不读写页面共享 `.Scratch`。
- `assets/scss` 模块使用 Dart Sass 2.3.0 验证；维护者工具链与 CI 固定同一版本，后续新版本需另行评估。
