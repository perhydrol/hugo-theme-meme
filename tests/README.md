# 本地实验与回归测试

这套测试在本机直接调用 Hugo、Chrome 和本地静态服务器，不依赖 GitHub Actions，也不会部署任何内容。`.github/workflows/ci.yml` 只运行同等的校验命令，且只申请 `contents: read` 权限。

## 环境要求

- Node.js 22+（本次验证使用 v26.15.0）
- **Hugo Extended 或标准版 `0.173.0`+**，主题的 `min_version` 也是 `0.173.0`
  - 用 `HUGO_BIN` 指定可执行文件；未设置时使用 `PATH` 上的 `hugo`
  - 本次验证：`hugo v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64`
  - 通过 `npm view` 等发布元数据确认的 TypeScript、Oxlint、Oxfmt 版本见根目录锁文件
- **Dart Sass 2.3.0**，供 Hugo 0.173 的 `toCSS` 使用
  - 放到 `PATH`，或者用 `DART_SASS_BINARY` 指向 `sass` / `sass.bat` / `sass.exe`
  - 本次验证固定使用 `sass 2.3.0`；主题 SCSS 已迁移到 Sass 模块，不使用 `@import`、斜杠除法或将在后续版本弃用的 `calc()` 插值
  - 迁移前的 `1.109.0` 只保留为一次性基线对照，不是当前验收工具
- Chrome / Chromium（通过 `playwright-core@1.66.1` 驱动）
  - 本次验证使用 Google Chrome `159.0.8154.113`（Windows 10 IoT Enterprise LTSC，10.0.19044，64 位）
  - 默认自动探测系统 Chrome/Edge，也可以设置 `CHROME_BIN`
- 网络：依赖 CDN 的用例需要访问 jsDelivr；第三方治理用例首次运行会从 npm registry 下载固定版本测试包到 `tests/.cache/packages`，之后离线复用；部分测试会屏蔽 Google Fonts 以免等待外部字体。Algolia 与 Fediverse 发布均使用受控替身，不调用真实付费服务，也不向真实实例发布内容。
- 维护者工具链在仓库根目录由 pnpm 管理；测试包保留自己的 `package-lock.json`，由 npm 安装 `playwright-core` 与 `jsqr`，两个目录不混用包管理器。

## 运行

```powershell
# 仓库根目录：维护者工具链
pnpm install --frozen-lockfile
pnpm typecheck          # 浏览器、Worker 两个项目分别检查
pnpm lint               # Oxlint
pnpm format:check       # Oxfmt

# 测试目录：本地构建与浏览器用例
$env:HUGO_BIN = "C:\path\to\hugo.exe"           # Hugo 0.173.0+
$env:DART_SASS_BINARY = "C:\path\to\sass.bat"   # 或在 PATH 上提供 sass
# $env:CHROME_BIN = "C:\Program Files\Google\Chrome\Application\chrome.exe" # 可选

cd tests
npm ci
npm run test:build      # Hugo 构建、类型产物、依赖、指纹、增量重建
npm run test:browser    # Playwright + 本地静态服务器
npm test                # 全部
```

每次测试会在系统临时目录创建独立站点，以 junction/symlink 引用当前主题，不会写出到仓库；浏览器用例使用临时端口启动静态服务器，并在结束时关闭自己的浏览器上下文。

`node tests/migration-report.mjs <output.json>` 可重复采集四个样站的脚本清单、文件字节数、脚本标签顺序和 SRI 值；报告不需要 npm 依赖，只使用 Node 内置模块与 Hugo。

## 覆盖范围

- **第一阶段依赖兼容**（`phase1.test.mjs`）
  - 三份新版示例配置可构建，且没有启用重复的默认 `[params.lib.path]` 路径 / 默认 `lunr_lang` 德语文件
  - `tests/fixtures/legacy-en-config.toml` 保留改动前的英文配置快照；旧路径继续覆盖主题默认值
  - 默认 jsDelivr 地址、自定义 CDN、单项覆盖、`host = "/"` 本地路径、Giscus/Utterances/不蒜子完整服务地址
  - 修改清单中一个包的版本会同步改变该包全部资源，同时保留用户单项覆盖
  - `meme` 命名空间与站点 `data/dependencies.toml` 的其他根键共存
  - 未知资源类型、缺失 `version`、缺失 `lang` 占位符参数时构建失败，错误包含请求的资源类型和缺失字段
- **KaTeX**（`katex.test.mjs`、`browser.test.mjs`）
  - 四个资源统一为 `0.19.1`；CDN 顺序 core → mhchem → auto-render
  - 行内、独立公式、化学式、缺失字形（strict `symbolNotInFont` 警告）与无效输入；单个公式错误后其他公式继续渲染
  - CDN 字体请求全部 200；本地 `host = "/"` 时字体相对 CSS 路径加载且无 404
  - 旧配置显式 0.13.0 路径仍可用
- **instant.page**（`instant-page.test.mjs`、`browser.test.mjs`）
  - 版本 `5.2.0`、入口 `instantpage.js`、单一 `type="module"` 脚本
  - 悬停站内链接与 `touchstart` 触发预取；带查询参数链接、外链不预取
  - 关闭时脚本不加载也不预取
- **qrcode-generator**（`qrcode.test.mjs`、`browser.test.mjs`）
  - 版本 `2.0.4`、入口 `dist/qrcode.js`、浏览器全局 `qrcode`
  - 用 `jsQR` 解码普通 URL、中文百分号编码路径、长路径，结果与 canonical/perma URL 完全一致
  - 查询参数、百分号编码和原始中文输入按 UTF-8 编码，无截断或重复编码
  - 旧配置显式 1.4.4 路径仍可使用；关闭分享时不加载二维码脚本
- **lunr-languages**（`lunr.test.mjs`、`browser.test.mjs`）
  - `lunr-languages@1.24.0`，保留 `lunr@2.3.9`；核实所有支持语言文件存在
  - 语言代码统一取 `.Site.Language.Lang` 的小写基础语言码
  - 英语、德语（含 `de-de` 地区码）、日语、`pt-br`、不支持语言与中文回退
  - 日语加载顺序、德语词干匹配、NFC 索引/查询规范化
  - 语言插件通过浏览器运行时观察 `builder.use(...)` 实际参数来验证，不再断言压缩后的变量名或表达式形状
- **组合验证**（`matrix.test.mjs`、`browser.test.mjs`）
  - 四项升级同时启用：德语搜索、KaTeX、二维码、instant.page 预取均工作且无控制台异常/同源 404
  - 相关功能全部关闭：输出不含第三方依赖 URL，浏览器没有第三方库请求
- **TypeScript 迁移构建**（`migration.test.mjs`）
  - 13 个原脚本都有同名顶层 TS 入口，`assets/js/` 只剩 `custom.js`，主题 TS 源码不含 Go 模板标记
  - 默认输出只有最终指纹主包与独立的 Fedishare 资源，没有旧 JS 路径、预渲染中间产物或重复入口
  - 通过 JS 构建期 `defines` 分别关闭每个功能，验证产物不再含该模块标记；完整产物确认白名单未序列化其他站点参数，关闭搜索时 Algolia 凭据不进入产物
  - 指纹开/关与 SRI 开/关四种组合：文件名 SHA-256 与最终字节一致，SHA-256/SHA-384 SRI 值与最终字节一致，关闭指纹时没有 integrity
  - 只改英文 `copy` 文案后重建：德语主包路径和字节不变；同条件下的增量产物与全新站点产物逐字节一致
  - 三份示例配置均生成非空 CSS 和主脚本；生产全开生成 `sw.js`，Fedishare 独立脚本非空
- **Dart Sass 2.3.0 样式迁移与 CSS 自定义属性架构**（`scss.test.mjs`、`migration-browser.test.mjs`）
  - 站点样式参数输出为最终 CSS 开头的前置 `:root` 变量块；默认与非默认字号、行高、宽度、时长、主色、字体、背景、图标色等只改变变量块，主题规则字节保持一致
  - 默认与非默认值下，首字下沉、列表标记、锚点过渡、内边距、`--header-height`、`--max-width` 与响应式断点通过 `var()`/`calc()` 及变量值保持原计算语义；SVG 品牌分支和浏览器计算样式均有断言
  - 全关配置不输出主题切换、语言切换、导航按钮、搜索、分享、评论、返回顶部、暗色主题和搜索响应式规则；默认配置保留对应规则；暗色默认主题和自定义主色按参数输出媒体查询、属性主题与变量引用
  - 站点 `_custom.scss` 支持纯 CSS、历史变量与 `blur`/`tabSize` 等混入，并可直接在 `:root` 覆盖 `--font-size`/`--duration` 等自定义属性；输出位于主题 CSS 末尾且不产生弃用警告；兼容桥的 `str-replace`、`strip-unit`、`defineColorHSL`、`light-theme`、`dark-theme` 均有断言
  - 弃用守卫同时识别 Hugo 的 `Dart Sass:` 警告前缀与原始 `DEPRECATED`/`DEPRECATION WARNING` 文本；方式与 `migrationCases()` 按名称取样，不依赖数组顺序
  - 修改站点 `_custom.scss` 后正常指纹重建并替换旧内容；多语言子路径下 `en`/`de` 样式隔离，字体路径带子路径，CSS 指纹与 SRI 摘要匹配最终字节
  - 主题源码保护检查：不存在 `@import`，也不存在 `calc()` 内 Sass 插值
- **第三方服务治理与安全**（`governance.test.mjs`、`governance-browser.test.mjs`）
  - Gitalk：启用时每次构建警告一次且不输出任何密钥/模板/容器，直接请求旧资源类型在构建期失败；其他评论服务继续工作
  - Valine：保留兼容加载入口，启用时每次构建警告一次且不记录凭据值；评论自动/手动加载只初始化一次，失败显示提示并只重试失败服务
  - Google Analytics：只接受合法 GA4 `gtag` + `G-*`，旧 `analytics` 分支或 `UA-*` 只告警迁移且不请求；每页只配置一次
  - 延迟模式：`lazyLoadThirdParty = true` 时触发前不输出服务脚本/预连接/像素、不连接服务商；点击后只初始化一次，失败显示提示并只重试失败服务
  - 仅同源示例：`config-examples/same-origin` 冷加载、滚动、主题切换、复制、搜索与分享全程零外部请求尝试；启用 Service Worker 的二次访问同样零外部请求；本地 KaTeX 字体与主题 WOFF2 正常请求且无同源 404
  - SRI：清单与 `data/third_party_integrity.toml` 自洽；静态标签和动态加载器均校验跨域匿名脚本；错误摘要与缺少 CORS 的资源被浏览器拒绝且不绕过；改写 URL 必须显式提供摘要或 `"none"`；修改清单版本但未更新摘要时构建失败
  - CSP：测试服务器下发仅同源强制策略后，主题、搜索、KaTeX 与主题切换仍正常；带引号、尖括号和非 ASCII 字符的标题、搜索结果与 Mermaid 源码保持文本节点而非 HTML
  - 构建期 Fediverse：站点 `data/fediverse_instances.toml` 的本地实例列表优先于远程请求
  - 真实固定包集成：`mathjax@4.1.3`（含本地 `@mathjax/mathjax-newcm-font@4.1.3`、`@mathjax/mathjax-mhchem-font-extension@4.1.3`）渲染行内/独立/AMS/mhchem/长公式并保持同源；缺少本地字体包时报告失败、保留原始 TeX 且不回落公共 CDN；`mermaid@9.4.3` 渲染多图、保存源码并在主题切换后重绘；`algoliasearch@5.68.0` + `instantsearch.js@5.0.1` 使用受限搜索 Key 完成查询与结果渲染
- **Hugo 模板架构现代化**（`template-modernization.test.mjs`）
  - 固定样站的结构化基线：输出路径、重定向、canonical、head 元数据、脚本顺序、正文 token（保留 `pre` 空白）、重复 ID、JSON/XML 解析结果与资源指纹
  - 主题副本插桩验证首页、文章、栏目/嵌套栏目、分类集合/词条、标签集合/词条、404、SearchIndex、Algolia、RSS、Atom 的默认命中与基础布局；删除分类模板后的兜底
  - 站点同路径覆盖、六组 `custom/` 扩展入口的出现次数与顺序、普通局部模板覆盖、完整页面模板覆盖、站点 Render Hooks 覆盖主题 `_markup` 钩子
  - 主题 Render Hooks 输出标题锚点/TOC 链接、外链 `target`/`rel`、图片标题说明与属性转义，同时保留脚注、表格、首字下沉、强调点与摘要装饰清理
  - 列表年份/月份/生肖/i18nYear、跨年归档、空栏目、分页、`hideInHomepage`、显式 false/空值/页面参数优先级、站点数据与语言辅助模板
  - 本地搜索纯文本与 Algolia HTML 字段/顺序/类型、订阅嵌套栏目/唯一 ID/绝对链接/空站/单篇/多语言子路径、输出格式组合、Hugo server 增量重建
  - 引号、尖括号、实体、中文/日文与 Markdown 在 HTML、JSON-LD、搜索和订阅中的转义边界
- **TypeScript 迁移行为**（`migration-browser.test.mjs`）
  - A：共享 `throttle` 的首调用/尾调用及回调上下文、连续滚动、页头自动隐藏、返回顶部、单次菜单切换、resize/滚动收起、多语言悬停与跳转、单语言无切换器、仅生产且同主机强制 HTTPS、缺失目标节点、404 无脚本
  - B：首屏偏好设置早于 `DOMContentLoaded`、系统/用户/强制覆盖、三态循环、meta 颜色、同源多标签 `storage` 同步、Giscus/Utterances `postMessage` 主题、Mermaid 配置可见与重绘、评论自动/手动单次加载、无提供方、脚本失败、代码块/行号表复制、自动隐藏、原生成功与拒绝、polyfill 成功与失败、带引号/换行/中文/模板插值文案
  - C：Algolia 成功、单条、空结果、同步抛错、异步拒绝与恢复；本地化文案和截断；双开时两者各初始化一次并按各自触发；Lunr 首页和嵌套页在 `/docs/en`、`/docs/de` 下请求对应语言索引并实际注册 `lunr.de`；外部搜索库缺失时导航与暗色模式仍可用
  - D：Fedishare 预填、长描述截断、缺字段不抛错、实例记忆、Mastodon 跳转与编码、NodeInfo 发现 misskey、缺 links/software 回退、超时回退；Service Worker 根路径/子路径注册及作用域、无指纹、开发或关闭时不注册、同源网络优先、在线更新缓存、跨域绕过、更新激活、离线命中与未缓存 503
  - E：`custom.js` 翻译插值、共享函数/`window.meme`、DOM 回调、仅执行一次且仅产生一个主包请求；空覆盖字节一致；`layouts/partials/custom/script.html` 内联模板仍运行

## 维护者检查与注入验证

- `pnpm run typecheck`：同时运行 `tsconfig.browser.json`（DOM）与 `tsconfig.worker.json`（仅 WebWorker，排除页面入口）
- `pnpm run lint`：Oxlint，0 warnings / 0 errors
- `pnpm run format:check`：Oxfmt，全部匹配
- 故意在 `assets/ts/header.ts` 追加 `const __migrationTypeProbe: number = "browser type error";` 后，浏览器项目检查失败（TS2322，退出码 2）；恢复文件后通过
- 故意在 `assets/ts/sw.ts` 追加同样的错误后，Worker 项目检查失败（TS2322，退出码 2）；恢复文件后通过
- 根工具链版本：Node `v26.15.0`、pnpm `12.30.1`、TypeScript `7.1.2`、Oxlint `1.99.0`、Oxfmt `0.84.0`

## TypeScript 迁移本地验证记录（历史，2026-12-24）

- 代码基线：`d5ceb8e`（迁移实现与测试）；后续只增加 CI、文档与配置示例说明
- 操作系统：Microsoft Windows 10 IoT 企业版 LTSC `10.0.19044`，64 位
- Hugo：`v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64`；Dart Sass `1.109.0`
- 浏览器：Google Chrome `159.0.8154.113`（headless，`playwright-core@1.66.1`）；未运行 Firefox、Safari 或旧版本浏览器
- 网络条件：jsDelivr 可访问；部分字体请求由测试主动屏蔽；Algolia、Fediverse、Service Worker 的故障与成功场景由本地受控替身覆盖
- `npm ci`：从 `tests/package-lock.json` 安装 2 个包成功
- `npm test`：**72 / 72 通过**（34 条构建用例 + 38 条浏览器用例），`fail=0`、`skipped=0`
- 检查结果：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 均退出码 0
- 体积/请求基线、分入口字节差值、兼容入口与未验证项见 [迁移交接记录](../docs/typescript-migration-handoff.md)

## Dart Sass 2.3.0 迁移验证记录（2026-12-24）

- 迁移前基线：`1492fc5`；验收编译器：Dart Sass `2.3.0`，对照基线 `1.109.0`
- 操作系统：Microsoft Windows 10 IoT Enterprise LTSC `10.0.19044`，64 位
- Hugo：`v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64`
- 验证节点：`2.3.0` 下 8 个样站（三份示例配置、default、all-off、production-full、multilingual-subpath、custom-override）全部构建通过，无 Sass 弃用警告
- 浏览器：Google Chrome `159.0.8154.113`（headless）；40 对整页截图 SHA-256 全部一致，计算样式仅 `--header-height` 自定义属性原始表示不同；未运行 Firefox、Safari、Chrome 90 等旧引擎
- `npm ci`：从 `tests/package-lock.json` 安装 2 个包成功
- `npm test`：**80 / 80 通过**（42 条构建用例 + 38 条浏览器用例），`fail=0`、`skipped=0`
- 负向验证：临时硬编码代码内边距后 `SCSS arithmetic` 用例失败；临时把 `string.unquote` 改回全局 `unquote` 后弃用守卫失败（捕获 `DEPRECATED [global-builtin]`）；均恢复后重跑通过
- 检查结果：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 均退出码 0
- 体积、样站矩阵、兼容例外与未验证项见 [Dart Sass 迁移交付报告](../docs/dart-sass-migration-handoff.md)

## 第三方服务治理验证记录（2026-12-24）

- 操作系统：Microsoft Windows 10 IoT 企业版 LTSC `10.0.19044`，64 位
- Hugo：`v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64`；Dart Sass `2.3.0`
- 浏览器：Google Chrome `159.0.8154.113`（headless，`playwright-core@1.66.1`）；未运行 Firefox、Safari 或 Chrome 90 等旧版本
- 真实固定包：`mathjax@4.1.3` + `@mathjax/mathjax-newcm-font@4.1.3` + `@mathjax/mathjax-mhchem-font-extension@4.1.3`、`mermaid@9.4.3`、`algoliasearch@5.68.0`、`instantsearch.js@5.0.1`；Algolia 查询使用本地路由替身，不访问真实搜索服务，也不使用真实密钥
- `npm test`：**105 / 105 通过**（54 条构建用例 + 51 条浏览器用例），`fail=0`、`skipped=0`；其中第三方治理用例 25 条（12 条构建 + 13 条浏览器）
- 检查结果：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 均退出码 0
- 未验证范围：Chrome 90 / Firefox 90 / Safari 15.0 真机、真实付费 Algolia 服务与真实密钥、Giscus/Utterances/Disqus/Valine/Remark42 线上后端；服务清单、迁移指南、CSP 示例与版本决定分别见 [第三方服务参考表](../docs/third-party-services.md)、[Valine 迁移指南](../docs/valine-migration.md)、[Gitalk 移除指南](../docs/gitalk-migration.md)、[CSP 示例](../docs/content-security-policy.md) 与 [升级决定记录](../docs/third-party-upgrade-decisions.md)

## Hugo 模板架构现代化验证记录（2026-12-24）

- 开工基线：`76ea192`；Hugo `v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64`；Dart Sass `2.3.0`
- 操作系统：Microsoft Windows 10 IoT Enterprise LTSC `10.0.19044`，64 位
- 浏览器：Google Chrome `159.0.8154.113`（headless，`playwright-core@1.66.1`）；未运行 Firefox、Safari 或旧版本浏览器
- `npm run test:build`：**68 / 68 通过**（含新增模板用例 14 条）；`npm run test:browser`：**51 / 51 通过**；`fail=0`、`skipped=0`
- 检查结果：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 均退出码 0
- 结构化输出差异仅两项并已解释：修复 `fedishare_page` 共享 Scratch 导致的 `page/2` 脚本污染；修复 Windows 下嵌套栏目路径分隔符
- 缓存评估：正式计时收益落在波动范围，未保留新增缓存；性能原始记录、查找对照表与保留状态见 [模板现代化交付报告](../docs/hugo-template-modernization-handoff.md) 与 [查找与覆盖对照表](../docs/template-lookup.md)
