# MemE Dart Sass 2.3.0 样式迁移交付报告

日期：2026-12-24。迁移前仓库基线为 `1492fc5`。本次只修改主题 SCSS、相关测试、CI 固定版本与文档；Hugo 构建链路、语言路径、指纹、SRI、第三方库版本与前端脚本保持不变。

## 1. 编译器与可重复环境

| 项目 | 版本 / 路径 |
| --- | --- |
| Hugo | `v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64` |
| 验收 Dart Sass | `2.3.0`（官方 Windows x64 独立二进制，放入 `PATH` 的 `sass`） |
| 基线 Dart Sass | `1.109.0`（仅用于迁移前后对照） |
| 操作系统 | Microsoft Windows 10 IoT Enterprise LTSC `10.0.19044`，64 位 |
| Node.js | `v26.15.0`（仅维护者测试与工具链） |
| Chrome | `159.0.8154.113`（headless，`playwright-core@1.66.1`） |

独立 Sass 版本在本地通过独立目录切换 `PATH` 验证；项目不写入 Node.js 依赖到站点构建。CI 两个任务通过工作流级 `DART_SASS_VERSION: '2.3.0'` 共用同一固定版本，继续保持只读权限与无前端依赖的干净构建任务。

## 2. 基线证据

- `1.109.0` 下 8 个样站全部构建通过：`en`、`zh-cn`、`zh-tw`、`default`、`all-off`、`production-full`、`multilingual-subpath`、`custom-override`；原有测试 72 / 72 通过。
- 未修改的 SCSS 在 `2.3.0` 下全部失败。首个错误为：
  - `en` / `zh-cn` / `zh-tw` / `default` / `production-full` / `multilingual-subpath`：`assets/scss/layout/_header.scss:60:18`，`Undefined operation "18px * (1em / 1em)"`（`strip-unit` 内的斜杠变成 2.x 列表分隔符）。
  - `all-off`：`assets/scss/base/_max-width.scss:1:11`，`Undefined operation "18px * 36em / 1em5"`。
  - `custom-override`（非默认字号 17px）：`Undefined operation "17px * (1em / 1em)"`。
- 修复算术除法与全局内置函数后，`1.109.0` 与 `2.3.0` 在全部 8 个样站上输出逐字节一致的 CSS；默认 16px / 行高 2 / 时长 0.5s 时核对为 `8px` 首字下沉上边距、`0.25s` 锚点过渡、`2px 4px` 代码内边距，非默认值同样按参数变化。
- 模块化完成后，全部样站（含自定义覆盖）在 `2.3.0` 下构建通过且 Sass stderr 无任何 `DEPRECATED` 警告；SCSS 中不再存在 `@import`、斜杠除法、全局内置函数或 `calc()` 内 Sass 插值。

## 3. 实现摘要

- **算术修复**：`utils/_functions.scss` 的 `strip-unit`、`layout/_list.scss` 的宽高三等分、`layout/_single.scss` 的首字下沉、过渡时长和内边距改用 `math.div`；字符串、类型、单位判断分别改用 `sass:string`、`sass:meta`、`math.is-unitless`。合法的 `grid-column: 1 / -1`、CSS `calc()` 与斜杠列表保持原样。
- **模块迁移**：入口顶部集中声明带命名空间的 `@use`；所有工具、基础、主题、布局、组件、页面和第三方样式模块只导出函数或 `styles` 混入，由入口按原顺序调用并显式传参，加载模块时不提前输出 CSS。关闭功能时不会访问未定义变量。
- **用户覆盖**：`assets/scss/custom/_custom.scss` 由 `resources.Get` 读取后追加到入口末尾；不再使用 `@import`。纯 CSS、历史变量（如 `$fontSize`、`$postWidth`、`$maxWidth`）、`alpha()`、`blur`、`tabSize` 等写法保持兼容，且覆盖修改会触发正常指纹更新。已知限制见 `assets/scss/custom/_custom.md`：该文件不是独立模块，不能写入 `@use`、`@forward` 或 `@import`。
- **废弃/即将废弃语法**：入口与各模块只使用 `@use`；页头高度改为 `math.max()` 编译期计算，去掉 `calc()` 内插值，输出由 `calc(max(...))` 变为等价像素值 `65.124px`（默认）或 `61.506px`（自定义样例）。
- **伴生文档**：`assets/scss` 下每个 SCSS 文件均有同名 `.md`，说明职责、导出契约、依赖与调用位置；`assets/scss/main.md` 与 `custom/_custom.md` 记录迁移示例与限制。

## 4. 体积与输出差异

默认英文示例站点（示例配置默认字号 18）：

| 形态 | 迁移前 `1.109.0` | 迁移后 `2.3.0` | 差值 |
| --- | ---: | ---: | ---: |
| 原始（expanded）CSS | 38,866 B | 38,667 B | -199 B |
| 压缩 CSS | 30,515 B | 30,377 B | -138 B |

自定义覆盖样例（17px、行高 1.9、文章宽 40、列表宽 38、时长 0.7s）：

| 形态 | 迁移前 `1.109.0` | 迁移后 `2.3.0` | 差值 |
| --- | ---: | ---: | ---: |
| 原始（expanded）CSS | 39,668 B | 39,469 B | -199 B |
| 压缩 CSS | 31,214 B | 31,076 B | -138 B |

压缩输出唯一样式差异是旧 `calc( max( /* brand */ 29.124px, /* menu */ 21.6px ... ) + 36px )` 变为 `65.124px`（自定义样例 `61.506px`），同时内部注释移除；其余规则、属性值、选择器和顺序逐字节一致。

## 5. 浏览器与回归验收

- 使用 Chrome `159.0.8154.113` 在隔离本地站点中成对比较迁移前（`1.109.0`）与迁移后（`2.3.0`）：
  - 视口：`375x812`、`738x900`、`739x900`、`1280x900`（断点 `max-width: 738px` 两侧）。
  - 页面：首页、文章列表、文章页、聚焦搜索框的首页、404。
  - 变体：默认示例配置；自定义 `_custom.scss` 覆盖加非默认字号、行高、宽度、时长与标点字形修正。
  - 共 40 个页面状态对（每变体 20 个），检查关键元素计算样式、首字下沉、列表伪元素、页头、搜索框、代码块、脚注、分享区、相关文章、页脚、布局溢出与滚动宽度；40 对整页截图 SHA-256 全部一致。
  - 计算样式唯一差异是 404 页 `--header-height` 自定义属性的原始文本由 `calc(...)` 变成解析后像素值；所有使用该变量的解析样式一致。
- 现有浏览器回归（TypeScript 迁移的 38 条）全部通过，覆盖主题切换、多语言、搜索、复制、评论、返回顶部等交互。
- 旧浏览器运行环境（Chrome 90、Firefox 90、Safari 15.0）本机没有对应二进制，未做真机验证；已做静态兼容审计：`backdrop-filter` 保留 `-webkit-` 前缀及 `@supports not` 实心背景回退，外观/文本尺寸声明保留前缀，`overflow: auto hidden`、`calc(max())`、CSS 变量等均在基线支持范围；压缩输出没有丢失回退声明。此项作为未验证项保留。

## 6. 测试与维护者检查

- `npm test`（`tests/`，Dart Sass `2.3.0`）：**80 / 80 通过**（42 条构建用例 + 38 条浏览器用例），`fail=0`、`skipped=0`。
- 新增 `scss.test.mjs`（8 条）：默认/非默认算术数值、条件输出、全关无残留、暗色默认主题与主色、用户覆盖纯 CSS/历史变量/混入、兼容桥函数与主题混入、覆盖增量重建、多语言子路径隔离与指纹/SRI、弃用警告格式守卫、源码无 `@import` 与 `calc()` 插值。
- 负向验证：
  - 临时把 `_single.scss` 的 `math.div` 内边距替换为硬编码 `2px 4px`，`SCSS arithmetic` 用例按非默认期望失败（退出码 1）；恢复文件后重跑通过（退出码 0）。
  - 临时把 `utils/_mixins.scss` 的 `string.unquote` 改回全局 `unquote`，弃用守卫捕获 `WARN Dart Sass: DEPRECATED [global-builtin]` 并失败（退出码 1）；恢复后重跑通过（退出码 0）。
- 指纹/SRI 组合沿用并扩展现有测试：CSS 与 JS 的 SHA-256 文件名、SHA-256/SHA-384 SRI 与最终字节一致，关闭时无 integrity。
- 维护者检查：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 均退出码 0。
- 独立构建：在无前端依赖的最终提交工作区中，用独立 Dart Sass `2.3.0` 构建 `en`、`zh-cn`、`zh-tw` 三份示例配置，均生成非空指纹 CSS、主 JS 与 Fedishare JS；详见 `tests/README.md` 迁移验证记录。

## 7. 兼容例外、回退与未验证项

- 兼容例外只剩用户覆盖入口不是独立 Sass 模块这一项；无 `@import` 警告，不全局关闭警告。
- 若模块化出现级联回归可回退对应模块迁移提交并保留算术修复；当前全部样站输出与基线逐字节一致，无级联回归。
- 未验证项：GitHub Actions 云端实际执行、Firefox/Safari/旧版本浏览器引擎、macOS/Linux 本地编译器加载路径、源码映射（主题发布压缩 CSS，不使用 source map）。
