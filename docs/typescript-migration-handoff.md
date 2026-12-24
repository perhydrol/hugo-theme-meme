# MemE 第三阶段 TypeScript 迁移交接记录

日期：2026-12-24。实现和本地验收已在此机器完成；未验证的环境单列在文末，不计入通过数。

## 1. 结果摘要

- `assets/js/` 中 13 个非空主题脚本均已迁为 `assets/ts/` 下严格类型检查的模块；旧内部 JS 文件已删除，只保留用户所有的空文件 `assets/js/custom.js`。
- 主脚本仍由 `js.Build` 从 `assets/ts/main.ts` 生成，再与经过 Hugo 模板渲染的 `custom.js` 合并、统一压缩、可选指纹并可选生成 SRI；最终发布为原来的 `js/meme.min.js` 系列路径，只有一个请求。
- 功能未启用时通过 esbuild 的编译期 `defines` 整模块消除；功能配置只按白名单经 `@params` 进入入口，未序列化完整 `.Site.Params`，关闭搜索时不会输出 Algolia 凭据。
- Fedishare 与 Service Worker 从各自 TS 入口独立编译；语言、子路径、生产开关、原有 URL/作用域与发布命名保持。Service Worker 仍为不带内容指纹的 `sw.js`。
- 用户站点仍由 Hugo 生成静态 JavaScript，不需要 Node.js、npm、pnpm 或 `node_modules`。根目录 pnpm 工具链只供维护者检查。
- `theme.toml` 的 `min_version` 按本次明确要求提升为 `0.173.0`；声明最低版本、本机目标版本和 CI 固定版本合并为同一个 `0.173.0` 版本线。
- 示例配置将 Hugo 0.158 起移除的顶层 `languageCode` 改为 `locale`；模板对数据、locale、语言名称与语言列表新 API 做了适配。旧 `languageCode` 配置本身会被 Hugo 0.173 拒绝，需要改名后使用。

## 2. 工具版本与可重复命令

| 工具 | 版本 | 用途 |
| --- | --- | --- |
| 操作系统 | Microsoft Windows 10 IoT Enterprise LTSC `10.0.19044`，64 位 | 本地验证环境 |
| Node.js | `v26.15.0` | 只用于守护者工具链和本地测试 |
| npm | `11.21.3` | `tests/` 独立锁文件安装与测试命令 |
| pnpm | `12.30.1` | 根目录开发工具，版本由 `package.json` 和 `pnpm-lock.yaml` 锁定 |
| TypeScript | `7.1.2` | 严格类型检查，`noEmit` |
| Oxlint | `1.99.0` | TypeScript 静态检查 |
| Oxfmt | `0.84.0` | TS、类型声明、配置与新测试的格式检查 |
| Hugo | `v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64` | 本机标准版二进制；Hugo 负责 TS 编译、CSS 与输出 |
| Dart Sass | `1.109.0` | Hugo 0.173 的样式工具，放在 `PATH`；`2.3.0` 与现有 SCSS 运算不兼容 |
| Playwright | `playwright-core@1.66.1` | 使用系统 Chrome 的本地驱动 |
| Chrome | `159.0.8154.113` | 唯一实测浏览器引擎 |
| jsQR | `1.4.0` | 二维码解码测试 |

根目录（维护者）：

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
```

测试目录（保留独立 npm 锁文件，不与 pnpm 混用）：

```powershell
$env:HUGO_BIN = "C:\path\to\hugo.exe"             # 0.173.0+
$env:DART_SASS_BINARY = "C:\path\to\sass.bat"     # 或在 PATH 上提供 sass
cd tests
npm ci
npm run test:build
npm run test:browser
npm test
```

CI 在 [ci.yml](../.github/workflows/ci.yml) 中拆成两个只读验证任务：`maintainer-checks` 执行冻结安装、类型、lint、格式与全部现有测试；`clean-user-build` 在不安装任何 node_modules 的全新检出中安装 Hugo 0.173.0 和 Dart Sass 后构建 en / zh-cn / zh-tw 三份示例，并断言 CSS、主脚本和 Fedishare 脚本非空。工作流没有部署 job，也没有写权限。工作流已用 YAML 解析器验证；未在 GitHub 远端实际运行，见“未验证项”。

## 3. 新旧脚本与入口对照

`assets/ts/` 顶层同名文件是 13 个迁移归属；共享实现放在 `assets/ts/lib/`。

| 旧路径（基线中已删除） | 新归属 | 产物与加载方式 |
| --- | --- | --- |
| `assets/js/main.js` | `assets/ts/main.ts` + `lib/throttle.ts` | `js/meme.min[.hash].js` 主包；`<head>` 中同步经典脚本 |
| `assets/js/back-to-top.js` | `assets/ts/back-to-top.ts` | 主包，按 `enableBackToTopAutoHide` 编译 |
| `assets/js/header.js` | `assets/ts/header.ts` | 主包，header 开启且布局为 flex 时编译 |
| `assets/js/nav-toggle.js` | `assets/ts/nav-toggle.ts` | 主包，同时受 header/flex 与 `enableNavToggle` 控制 |
| `assets/js/multilingual.js` | `assets/ts/multilingual.ts` | 主包，仅多语言且开启语言切换时编译 |
| `assets/js/force-https.js` | `assets/ts/force-https.ts` | 主包，仅生产且开启时编译 |
| `assets/js/dark-mode.js` | `assets/ts/dark-mode.ts` | 主包；首屏应用和交互分开导出 |
| `assets/js/comments.js` | `assets/ts/comments.ts` | 主包，仅生产且开启评论时编译 |
| `assets/js/copy.js` | `assets/ts/copy.ts` | 主包，仅开启复制时编译；保留 clipboard-polyfill 回退 |
| `assets/js/lunr-search.js` | `assets/ts/lunr-search.ts` + `lib/search.ts` | 主包；外部 Lunr 依赖仍按原顺序 `defer` |
| `assets/js/algolia-search.js` | `assets/ts/algolia-search.ts` + `lib/search.ts` | 主包；外部 InstantSearch 依赖仍 `defer` |
| `assets/js/fedishare.js` | `assets/ts/fedishare.ts` | 独立页入口，`<lang>/js/fedishare.min[.hash].js` |
| `assets/js/sw.js` | `assets/ts/sw.ts` | 独立 Worker 入口，固定根路径 `sw.js`，无内容指纹 |
| `assets/js/custom.js` | 保持原路径、用户所有 | 由模板渲染后放在主包主题代码之后，再统一处理 |

构建边界：

- 浏览器项目 [tsconfig.browser.json](../tsconfig.browser.json) 加载 `ES2020`、`DOM`、`DOM.Iterable`，排除 `sw.ts`；Worker 项目 [tsconfig.worker.json](../tsconfig.worker.json) 加载 `ES2020`、`WebWorker`，只包含 `sw.ts`。共享基础配置启用 `strict`、`isolatedModules`、`noEmit`；另开启 `noUncheckedIndexedAccess` 等严格选项。
- `types/browser/params.d.ts` 声明唯一的 `@params` 白名单形状；第三方全局只声明本主题实际使用的最小接口。没有用宽泛 `any` 掩盖边界。
- 3 个入口都使用 `resources.Get` + `js.Build`、`format=iife`、`target=es2020` 和显式 `targetPath`。主包构建目标为语言相关的中间路径，最终再经 `resources.Concat` / `Minify` 到旧位置；独立页和 Worker 不需要中间拼接。
- [script.html](../layouts/partials/script.html) 按 `MEME_ENABLE_*` defines 构建主入口。参数只包含已启用功能需要的值；i18n 文案、主题色、复制回退地址、搜索语言/索引、Algolia 浏览器凭据、HTTPS 目标主机分别经 `@params` 传入。
- 主入口先执行首屏暗色偏好，再注册各 DOM 就绪初始化。搜索模块在 DOM 就绪后才读取外部全局，索引在首次查询时才请求；库缺失不会在 head 阶段抛错。
- 索引地址取 Hugo `SearchIndex` 输出格式的 `.RelPermalink`，包含部署子路径与语言前缀，不再按页面深度拼 `../`。同一语言的首页与嵌套页得到同一个地址。
- 指纹与 SRI 只针对最终发布字节计算。关闭指纹时不输出完整性值；指纹开启时校验 SRI 算法、值与最终文件一致。
- [fedishare-script.html](../layouts/partials/components/fedishare-script.html) 传 `fedishareNodeinfoTimeout`，默认 5000 ms；示例配置已加入该可选参数。
- [service-worker.html](../layouts/partials/components/service-worker.html) 直接编译 `sw.ts`，仅在生产和开关同时开启时输出内联注册；没有把 Worker 或页面入口混入另一个类型项目。

## 4. 公共入口、覆盖方式与兼容差异

1. **站点主题覆盖**：`assets/js/custom.js` 仍是空文件，可被站点同名文件覆盖。它继续作为 Go 模板执行（可调用 `i18n` 等），随后与主题编译结果之间插入显式 `;` 分隔符，再统一压缩一次、指纹一次。空覆盖不改变最终字节，非空覆盖不产生额外请求。`layouts/partials/custom/script.html` 的内联扩展点保持不变。
2. **共享函数**：保留 `window.throttle`、`window.delayTime`、`window.getCurrentTheme`、`window.changeMode`，并新增稳定对象 `window.meme`。始终有 `window.meme.throttle` 与 `delayTime`；仅当主题暗色模块开启时有 `getCurrentTheme` 与 `changeMode`。这些名称来自旧主包/暗色模块的全局 lexical 绑定，现由主入口显式导出，供模板内联脚本、`custom.js` 和覆盖模板使用。
3. **评论脚本**：第三方模板仍提供全局 `loadComments()`，包括 Giscus、Utterances、Gitalk、Valine、Disqus、Remark42；`assets/ts/comments.ts` 保留自动/手动入口，并对缺失提供方、缺失节点和同步异常做隔离。Giscus/Utterances 的主题设置仍调用 `getCurrentTheme()`。
4. **Mermaid**：实际模板已把配置写为 `window.mermaidConfig`，并在同一段内联脚本调用 `mermaid.initialize`；暗色模块优先读取该属性，同时保留旧站点覆盖模板仍用顶层 `const mermaidConfig` 的 bare-name 回退。浏览器测试使用真实模板顺序和受控 Mermaid 替身验证配置可见性、主题切换、清 `data-processed`、恢复 `data-graph` 与重绘。
5. **公开差异**：直接覆盖已删除内部文件（例如站点自己的 `assets/js/header.js` 或 `assets/js/dark-mode.js`）的旧做法不再生效。迁移方式是覆盖对应的 `assets/ts/header.ts` 等同名模块，或改用 `assets/js/custom.js` / `layouts/partials/custom/script.html`。站点按主题模块消费函数的导出，不再依赖彼此偶然的顶层变量。
6. **Hugo 配置差异**：示例配置使用 `locale`；模板不再引用已移除的 `.Site.Data`、`.Site.LanguageCode`、`.Site.Languages`、`LanguageName` / `.Language.LanguageName`。旧版 `languageCode` 站点配置必须改名，旧版 `languageName` 请改用 `label`。三个 README 的“更新”段和 [CHANGELOG.md](../CHANGELOG.md) 已说明。

## 5. 验收结果

实现在提交 `6846fff`，旧内部脚本删除在 `e167351`，完整行为测试在 `d5ceb8e`。以下命令均在本机上述环境执行。

| 检查 | 命令/证据 | 预期 | 实际 | 结论 |
| --- | --- | --- | --- | --- |
| 浏览器与 Worker 类型 | `pnpm typecheck`；故意注入探针另行执行 | 均通过；两个项目各自失败 | 正常均退出 0；浏览器探针 `assets/ts/header.ts` TS2322 退出 2；Worker 探针 `assets/ts/sw.ts` TS2322 退出 2；恢复后通过 | 通过 |
| Lint | `pnpm lint` | 退出 0 | `Found 0 warnings and 0 errors` | 通过 |
| 格式 | `pnpm format:check` | 退出 0 | 27 个文件匹配 | 通过 |
| 测试安装 | `tests/` 下 `npm ci` | 按锁文件成功 | 安装 2 个包成功 | 通过 |
| 全部自动化测试 | `tests/` 下 `npm test`（Node `--test-concurrency=1`） | 0 失败、0 跳过 | **72 通过 / 0 失败 / 0 跳过**（构建 34，浏览器 38） | 通过 |
| 独立无依赖构建 | 在 `49b9357` 的干净 worktree 中确认根与 `tests/` 都无 `node_modules`，仅用 Node 内置模块运行 `node --test tests/migration.test.mjs` | 示例构建与产物断言通过 | 6 / 6 通过；en、zh-cn、zh-tw 均生成非空 CSS/主脚本，生产样例生成 Fedishare 与 `sw.js` | 通过 |
| CI 配置 | `.github/workflows/ci.yml`；YAML `valid` + 本地同命令 | 仅只读校验、不部署 | YAML 退出 0；任务只有 `maintainer-checks`、`clean-user-build`；远端执行未发生 | 本地通过，远端未验证 |

分批行为矩阵（每条均有实际浏览器断言；用例集中位于 [migration-browser.test.mjs](../tests/migration-browser.test.mjs)，构建证据位于 [migration.test.mjs](../tests/migration.test.mjs)）：

| 批次 | 实际执行的关键用例 | 观察结果 | 结论 |
| --- | --- | --- | --- |
| A | 共享 throttle 首/尾调用与 `this`；连续滚动的最终 back-to-top/header 状态；一次点击只触发一次 change；resize 与滚动收起；语言悬停及跳转；开发/异主机/不匹配反例；缺目标节点首页、文章、404 | 首调用立即、尾调用取最后参数/上下文；最终 class 正确；计数 1、2、3；`/de/posts/hello/` 与 `lang=de-DE`；HTTPS 仅匹配主机生产跳转；无 pageerror | 通过 |
| B | 系统/保存偏好、三态循环、强制覆盖、跨标签存储；Giscus/Utterances 消息；Mermaid；评论自动/手动一次、无提供方、404 脚本；复制原生成功/拒绝、回退成功/失败、行号表、引号换行中文 | 首屏 `data-theme` 在 `readyState=interactive` 已设置；消息为 dark/light 对应主题；加载计数均为 1；拒绝显示 Error；复制文本为源码不含按钮/行号；无未捕获拒绝 | 通过 |
| C | Lunr 英语/德语/日语/pt-br/地区码/回退；运行时 `builder.use(lunr.de)`；Algolia 成功/单条/空/抛错/拒绝/恢复；双开；子路径首页/嵌套页；缺 Lunr | 实际插件对象一致；两语言索引 URL 为 `/docs/en/search.json`、`/docs/de/search.json`；Algolia 命中、标题换行/中文、截断和导航收起；失败不抛 pageerror；关闭搜索无库请求 | 通过 |
| D | Fedishare 预填、截断、缺字段、记忆、Mastodon、NodeInfo 发现与缺字段回退、超时；SW 根/子路径注册、作用域、无指纹、禁用/开发不注册、跨域、在线更新、升级、离线命中、未缓存 503 | 跳转目标均匹配预期编码；只访问本地受控路由，未真实发布；`sw.js` URL/scope 一致；`controllerchange` 后新 cache 为 `runtime-upgraded`；离线命中 version-2，未缓存返回 503 文本 | 通过 |
| E | 所有顶层入口、无 Go 标记、旧路径不出现、白名单、中间产物不发布；非空/空 `custom.js`；内联模板；旧入口删除 | 13 个顶层 TS 入口；仅 `custom.js` 留在 `assets/js`；非空自定义执行一次且一个主包请求；空覆盖哈希/字节相同；无旧路径/中间文件；`window.meme` 与裸全局均可用 | 通过 |

全量回归另包含基线已有的 28 条依赖构建用例与 12 条依赖浏览器用例，全部在此次 `npm test` 中重新通过，没有删除、跳过或削弱既有断言；Lunr 的语言断言已按计划从压缩变量名改为运行时插件与结果验证。

## 6. 冷启动基线、体积与请求

四个样站定义在 [migration-sites.mjs](../tests/lib/migration-sites.mjs)：默认英文示例、全关、生产全开（SRI + Service Worker）、多语言 `/docs/` 子路径。基线由迁移前提交 `bd3a7de` 加同一修正后的多语言样例配置生成；最终由相同脚本、相同配置、相同 Hugo/Sass 生成。原始报告见 [migration-baseline.json](typescript-migration-evidence/migration-baseline.json) 与 [migration-final.json](typescript-migration-evidence/migration-final.json)；报告不含临时站点。

| 样站 / 入口 | 基线字节 | 最终字节 | 差值 | 说明 |
| --- | ---: | ---: | ---: | --- |
| 默认 / 主包 | 8,951 | 11,608 | +2,657（+29.7%） | 类型运行时形状、DOM/存储/响应边界保护、显式错误路径、白名单参数对象、`window.meme` 出口 |
| 默认 / Fedishare | 2,389 | 3,677 | +1,288（+53.9%） | 仅打开分享专页时加载；增加 AbortController 超时、NodeInfo 字段校验、存储与节点保护 |
| 全关 / 主包 | 244 | 418 | +174（+71.3%） | 仍保留旧 `throttle`/`delayTime` 公开函数与兼容 API；其余功能模块已全部消除 |
| 生产全开 / 主包 | 9,352 | 11,996 | +2,644（+28.3%） | 同上；Giscus 配置/评论桥仍在主包内 |
| 生产全开 / Fedishare | 2,389 | 3,677 | +1,288（+53.9%） | 同上 |
| 生产全开 / `sw.js` | 1,235 | 808 | -427（-34.6%） | `js.Build` 直接压缩，并显式返回离线未命中的 503 Response |
| 多语言 en / 主包 | 9,257 | 11,877 | +2,620（+28.3%） | 每语言独立参数与输出；en/de 不串用 |
| 多语言 de / 主包 | 9,292 | 11,921 | +2,629（+28.3%） | 同上 |
| 多语言 en / Fedishare | 2,389 | 3,677 | +1,288（+53.9%） | 同上 |
| 所有样站 CSS | 20,832–30,846 | 相同 | 0 | 迁移未改变样式字节 |

默认样站的 HTML 脚本标签总数 8→8（外部/主包 `src` 标签 5→5）；全关 2→2（1→1）；生产全开 10→10（5→5）；多语言子路径 8→8（5→5）。默认浏览器运行时仍只请求同一个 `js/meme.min.*.js` 与一个可选的同样 `defer` 第三方搜索库；`custom.js` 合并后没有额外请求，关闭功能后没有第三方库或索引请求。第三方运行时依赖版本未变，未新增加载库；所有增长均为上述自有脚本源码/类型保护与兼容出口，且只发生在原有单请求内。全关的绝对值仍只有 418 字节。没有无法解释的 CSS 或请求增长。

## 7. 回退与下一阶段定位

- 整体回退：迁移前最后一个可用的旧管道检查点是 `bd3a7de`；之后依赖现代化成果均保留。实际仓库可按逆序回退 `6846fff`、`e167351`、`d5ceb8e` 及后续文档/CI 提交；不要动 `becedbe`、四个升级提交与 `03fac21`。恢复旧管道时要同时恢复 `assets/js/*.js` 注册点、旧模板拼装、`custom.js` 合并顺序和原测试；依赖清单与前两阶段升级成果不在此次回退范围内。
- 批次回退文件边界：A=`lib/throttle.ts`、`lib/dom.ts` 的共享准备、`back-to-top.ts`/`header.ts`/`nav-toggle.ts`/`multilingual.ts`/`force-https.ts` 与 A 用例；B=`dark-mode.ts`/`comments.ts`/`copy.ts`、Mermaid 的 `window.mermaidConfig` 输出与 B 用例；C=`lunr-search.ts`/`algolia-search.ts`/`lib/search.ts`、两份搜索第三方案内联边界、`script.html` 搜索参数与 C 用例；D=`fedishare.ts`/`sw.ts`、两个独立模板与 D 用例；E=`main.ts` 最终出口、`custom.js` 合并、旧入口删除、文档与 E 用例。共享 `main.ts`/`script.html` 是最终编排，局部回退时应连同对应测试一起恢复或重跑。
- 下一阶段精简运行时依赖的定位：
  - 复制：`assets/ts/copy.ts` 的 `initCopy` 与 `addCopyButtons`；回退库地址来自 `data/dependencies.toml` 的 `clipboard-polyfill`，不再有独立旧脚本。
  - 缩放：`layouts/partials/third-party/medium-zoom.html` 仍直接加载/调用第三方 `mediumZoom`；没有迁移成 TS 模块，保留原行为。
  - 二维码：`layouts/partials/third-party/qrcode-generator.html` 仍直接加载/调用 `qrcode`，URL 通过 `jsonify | safeJS` 传入；`assets/html/fedishare.html` 与 `post-share.html` 负责分享页/资源生成。
  - 其他：`data/dependencies.toml` 是版本单一来源；`layouts/partials/utils/lib.html` 的解析/覆盖逻辑未变；`layouts/partials/third-party/*.html` 仍保留第三方内联入口。

## 8. 未验证项与影响

| 项目 | 状态 | 影响与说明 |
| --- | --- | --- |
| Chrome 90 | 未验证 | 仅实测 Chrome 159；esbuild 语法目标为 ES2020 不等同于浏览器 API 实测，未声称兼容 |
| Firefox 90 | 未验证 | 本机没有对应真实引擎；不能以 Chrome 结果替代 |
| Safari 15 | 未验证 | 本机没有对应真实引擎；未做跨标签/Service Worker 的 Safari 实测 |
| GitHub Actions 远端执行 | 未验证 | 已写只读工作流并在本地解析 YAML；Linux runner、远端 Chrome、Dart Sass npm 全局安装和远程测试未实际跑过；不能记为通过 |
| 部署发布 | 未验证/未触发 | 验证工作流没有部署 job，也没有写权限；未向 GitHub Pages 发布 |
| 错误语言的故意负向注入 | 未验证 | 正常德语/日语运行时的插件调用与结果断言通过；两次在本地临时强制错误 `runtime["ja"]` 的负向试验在浏览器侧挂起并已终止，未取得干净的失败断言，未计入通过数；试验改动已恢复，工作树无残留 |
| 真实 Algolia / 付费搜索 | 未验证（有意隔离） | 成功、空、拒绝、抛错、双开均由受控客户端覆盖；不请求付费服务 |
| 真实 Fediverse 发布 | 未验证（有意隔离） | NodeInfo 发现、超时、回退与目标 URL 由本地 HTTPS 路由覆盖；只验证目标链接，不向真实实例发布 |
| 旧 Hugo 声明下限 0.141 | 不再支持 | 按明确要求将 `min_version` 提升到本机 0.173.0；未把更旧版本作为最终验收范围 |

已验证范围是 Chrome 159、Windows 10 上 Hugo 0.173.0 与 Dart Sass 1.109.0 的本地行为；任何未列出的浏览器、操作系统或 CI 环境不作兼容承诺。
