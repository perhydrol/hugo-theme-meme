# 第三方服务与外部请求参考表

这是 MemE 外部请求与第三方集成的唯一参考表。包版本与文件路径以 [`data/dependencies.toml`](../data/dependencies.toml) 为唯一来源；摘要以 [`data/third_party_integrity.toml`](../data/third_party_integrity.toml) 为唯一来源。服务迁移步骤见 [Valine 迁移指南](valine-migration.md) 与 [Gitalk 移除指南](gitalk-migration.md)，CSP 示例见 [内容安全策略示例](content-security-policy.md)。

## 1. 边界与总览

- **主题主动请求**：页面加载或用户点击主题生成的第三方脚本、样式、帧、预连接与预取。下表逐项列出。
- **用户点击外链**：分享按钮（X、Facebook、Mastodon、Fediverse 等）只在用户点击后打开目标站点；主题不在页面加载时连接这些分享站点。
- **文章外链资源**：文章 Markdown 中的图片、iframe、视频或链接属于站点内容，不归主题请求；只有 `enableImageHost`/`enableVideoHost` 改写 URL 时才改变资源来源。
- **站点自定义代码**：`layouts/partials/custom/*`、`assets/js/custom.js` 与站点覆盖模板可追加任意请求，不在此表覆盖范围内；应在站点自己的 CSP 与隐私说明中记录。

## 2. 服务参考表

| 集成 / 资产 | 用途与开关 | 生产限制 | 请求阶段 | 目标域 | 可见数据 | 失败表现 | 关闭 / 自托管路径 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 主题自产 CSS/JS、`sw.js`、`fedishare`、搜索索引 | 主题功能；`enableFingerprint`、`enableSRI`、`enableServiceWorker` 等控制 | Service Worker 仅生产且显式开启 | 页面 `<head>`、正文末尾、首次搜索、分享页或 Worker 注册 | 当前站点源 | 静态资源请求；Service Worker 只缓存同源请求 | 本站资源正常报错；`enableSRI = true` 时响应头需允许跨域匿名（如第三方站点嵌入） | 无第三方退出；`enableFingerprint` 与 `enableSRI` 语义保持原样 |
| Google Fonts（`fontsLink`） | 站点字体样式；由 `fontsLink` 非空启用 | 无 | `<head>`：`preconnect` 到 `fonts.gstatic.com`，同时输出异步 CSS `<link>` 及 `<noscript>` 回退 | `fonts.googleapis.com`、`fonts.gstatic.com` | IP、UA、来源页、字体文件名 | 字体回退到 CSS 字体栈，正文仍可读 | 设置 `fontsLink = ""`，改为系统字体或本地 WOFF2；CSS 内引用的字体文件需随样式一起自托管 |
| KaTeX（`katex@0.19.1`，清单 `katex*` 四项） | 数学与化学公式；全局 `enableKaTeX` 或页面 `katex` | 无 | 正文末尾 JSON 配置；DOM 就绪后依次加载 core、mhchem、auto-render 与样式；CSS 相对请求字体文件 | `cdn.jsdelivr.net`；字体文件随 CSS 所在 URL | IP、UA、页面 URL；公式文本只在本地渲染，不发往 CDN | 控制台记录初始化失败；原始公式与正文可读；无自动重试 | `params.lib.host = "/"` 并按 `params.lib.path` 指向本地文件；复制 `katex@0.19.1/dist` 时包含 `fonts/` |
| MathJax（`mathjax@4.1.3` `tex-mml-chtml.js`） | 数学、AMS 编号、mhchem；全局 `enableMathJax` 或页面 `mathjax` | 无 | 正文末尾 JSON 配置；DOM 就绪后设置 `window.MathJax` 并动态加载入口；需要时从 `[fonts]` 路径加载 mhchem 与 newcm 字体扩展组件 | 默认路径为 `cdn.jsdelivr.net`；同源脚本自动使用脚本目录下的 `fonts/`，也可用 `mathjaxFontsPath` 显式覆盖 | IP、UA、页面 URL；公式文本只在本地排版 | 控制台记录初始化失败；原始 TeX 仍可读；无自动重试 | 覆盖 `mathjax` 路径并复制完整包目录及字体包（`@mathjax/mathjax-newcm-font` 与 `@mathjax/mathjax-mhchem-font-extension`，放到脚本旁 `fonts/` 下的同名目录），使用 `disableMathJaxMenu` 可关闭菜单 |
| Mermaid（`mermaid@9.4.3` `dist/mermaid.min.js`） | 图表；全局 `enableMermaid` 或页面 `mermaid` | 无 | 正文末尾静态 `defer` 脚本；DOM 就绪后由 `assets/ts/mermaid.ts` 转换源码并渲染，暗色切换共用 `assets/ts/lib/mermaid.ts` 保存/恢复源码 | `cdn.jsdelivr.net` | IP、UA；图表源码只在本地处理 | 控制台记录 `Mermaid is not available` 或渲染失败；源码保留为可见文本 | 覆盖 `mermaid` 路径本地托管；版本选择与升级边界见 [升级决定记录](third-party-upgrade-decisions.md) |
| instant.page（`instant.page@5.2.0` `instantpage.js`） | 悬停/触摸预取站内链接；`enableInstantPage` | 无 | 正文末尾静态 `type="module" defer` 脚本；交互时由库发起同源 `prefetch` | 库脚本来自 CDN；预取目标仅为同源站内链接 | 库下载可见 IP/UA；预取请求携带站内目标 URL 到当前站点 | 库缺失时无预取；导航仍正常 | 关闭 `enableInstantPage` 或覆盖路径本地托管；不预取带查询参数与外链 |
| medium-zoom（`medium-zoom@1.1.2` `dist/medium-zoom.min.js`） | 文章图片缩放；`enableMediumZoom` | 无 | 正文末尾 JSON 配置；DOM 就绪后按需加载脚本并初始化 | `cdn.jsdelivr.net` | IP、UA；图片地址不发给第三方，只操作本地 DOM | 控制台记录初始化失败；图片正常显示；无自动重试 | 关闭 `enableMediumZoom` 或覆盖 `medium-zoom` 路径本地托管 |
| qrcode-generator（`qrcode-generator@2.0.4` `dist/qrcode.js`） | 文章分享二维码；需 `enablePostShare`、`postShareItems` 含 `qrcode` 且页面分享启用 | 无 | 文章页分享区静态 `defer` 脚本；DOM 就绪后读取当前 permalink 的 JSON 配置并在本地生成图片 | `cdn.jsdelivr.net` | IP、UA；permalink 不发给第三方，只写入本地二维码 | 控制台记录 QR 生成失败；分享区其他按钮可用 | 关闭分享二维码或覆盖 `qrcode` 路径本地托管 |
| clipboard-polyfill（`clipboard-polyfill@2.8.6` `dist/clipboard-polyfill.min.js`） | 无原生 Clipboard API 时的复制回退；`enableCopy` | 仅当 `navigator.clipboard` 不可用时请求 | DOM 就绪检测后按需动态加载 | `cdn.jsdelivr.net` | IP、UA；复制内容不离开浏览器 | 控制台记录回退加载失败；无复制按钮，页面其他功能正常 | 关闭回退由浏览器原生能力决定，或覆盖 `clipboard` 路径本地托管 |
| Lunr 搜索（`lunr@2.3.9`、`lunr-languages@1.24.0`） | 本地搜索；`enableLunrSearch` | 无 | `<head>` 中按顺序 `defer` 加载核心、tinyseg（日语）、stemmer、语言插件；搜索索引为本站同源 `search.json`，首次查询时才请求 | 库来自 `cdn.jsdelivr.net`；索引来自当前站点 | IP、UA；查询词只发往站内索引文件，不离开站点 | 控制台记录 `Lunr is not available` 或索引失败；导航、主题切换仍可用 | 覆盖 `lunr`、`lunr-tinyseg`、`lunr-stemmer`、`lunr-lang` 路径本地托管；或关闭搜索 |
| Algolia / InstantSearch（`algoliasearch@5.68.0`、`instantsearch.js@5.0.1`） | Algolia 托管搜索；`enableAlgoliaSearch` | 无 | `<head>` 中依次 `defer` 加载客户端与 InstantSearch；初始化只发生一次；输入时向 Algolia 查询 | 脚本来自 `cdn.jsdelivr.net`；查询发往 `*.algolia.net`（由官方客户端决定具体主机） | 搜索词、公开搜索用 App ID 与受限 API Key、IP、UA | 控制台记录初始化/查询失败；页面与导航仍可用；无自动重试 | 关闭 `enableAlgoliaSearch` 改用 Lunr，或覆盖脚本路径；只允许使用公开搜索所需的受限凭据 |
| Giscus（服务 URL） | GitHub Discussions 评论；`enableComments`、`enableGiscus` | 仅生产环境 | DOM 就绪后自动加载，或点击 `#load-comments` 后加载；只初始化一次 | `giscus.app`；评论 iframe 内可能加载 GitHub 静态域名 | 文章路径/标题映射、仓库与分类配置、主题、IP、UA | 显示“加载失败”提示与显式重试按钮，不影响正文与暗色模式 | 关闭 `enableGiscus`；自托管评论改用 Remark42 |
| Utterances（服务 URL） | GitHub Issues 评论；`enableComments`、`enableUtterances` | 仅生产环境 | 同上；按 `autoLoadComments` 决定自动或点击后加载 | `utteranc.es`；iframe 内可能加载 GitHub 静态域名 | 文章路径/标题映射、仓库与标签、主题、IP、UA | 显示加载失败与重试按钮 | 关闭 `enableUtterances`；自托管改用 Remark42 |
| Disqus（`https://<shortname>.disqus.com/embed.js`） | Disqus 评论；`enableComments`、`enableDisqus`、`disqusShortname` | 仅生产环境 | 同上；加载前通过 `disqus_config` 提供当前页面 URL、标识与标题 | `<shortname>.disqus.com` 及 Disqus 后续域名 | 页面 URL、标识、标题、IP、UA、评论输入 | 显示加载失败与重试按钮 | 清空 `disqusShortname` 并关闭 `enableDisqus`；不存在主题内自托管替代 |
| Valine（`valine@1.4.14` `dist/Valine.min.js`） | LeanCloud 评论；`enableComments`、`enableValine` | 仅生产环境；显式开启时每次构建警告一次 | 同上；加载后向 `valineServerURLs` 或 LeanCloud 后端、表情 CDN 发请求 | `cdn.jsdelivr.net`；实际后端由 `valineServerURLs` 决定，不能只看域名判断 | 评论内容、昵称/邮箱/链接（由 `valineMeta` 决定）、页面路径、可选 IP、App ID/Key、IP/UA | 显示加载失败与重试按钮；LeanCloud 停服后页面仍可读 | 关闭 `enableValine`；迁移与只读存档见 [Valine 迁移指南](valine-migration.md)；覆盖 `valine` 路径仅替换前端脚本 |
| Remark42（`remark42Host` `/web/*.js|mjs`） | 自托管评论；`enableComments`、`enableRemark42`、`remark42Host` | 仅生产环境 | DOM 就绪或点击加载；先写 `remark_config`，再按 `remark42Components` 加载组件脚本 | 站点配置的 `remark42Host` | 评论内容、页面标题/URL、主题、组件配置、IP/UA | 显示加载失败与重试按钮 | 本身就是自托管路径；关闭 `enableRemark42` 可完全停用 |
| Google Analytics 4（gtag） | 访问统计；`enableGoogleAnalytics`、`trackingCodeType = "gtag"`、`trackingID = "G-..."` | 仅生产环境 | 默认 `<head>` 中 `preconnect` 到 `googletagmanager.com` 并 `async` 加载 `gtag.js`；`lazyLoadThirdParty = true` 时等待按钮触发 | `www.googletagmanager.com`、`www.google-analytics.com` 后续统计请求 | IP、UA、页面 URL/标题、来源页、设备信息 | 页面阅读不受影响；延迟模式显示失败提示与重试按钮 | 关闭 `enableGoogleAnalytics`；旧 `analytics` 分支或 `UA-*` 只告警迁移且不发请求，不自动推断衡量 ID |
| Yandex.Metrika | 访问统计；`yandexMetrikaId` 非空 | 仅生产环境 | 默认 `<head>` 内联初始化并加载 `tag.js`，另有 `<noscript>` 像素；延迟模式等待按钮触发 | `mc.yandex.ru` | IP、UA、页面 URL、点击/链接统计 | 页面阅读不受影响；延迟模式显示失败提示与重试按钮 | 清空 `yandexMetrikaId` |
| 不蒜子 Busuanzi（服务 URL） | 页面/站点 UV/PV；`displayBusuanziPagePV`、`displayBusuanziSiteUVAndPV` | 仅生产环境 | 默认正文末尾 `async` 脚本；延迟模式等待按钮触发 | `busuanzi.ibruce.info` | IP、UA、页面 URL | 计数区域保持空白，正文与其他功能正常；延迟模式可重试 | 关闭两个显示开关；或用 `params.lib.path.busuanzi` 指向兼容自托管脚本 |
| Google AdSense | 广告；`enableGoogleAutoAds`、`enableGoogleAdUnits`、`googleAdClient` 与广告位参数 | 仅生产环境 | 默认 `<head>` `async` 加载 `adsbygoogle.js`，自动广告或文章页 `<ins>` 内联推入队列；延迟模式等待按钮触发 | `pagead2.googlesyndication.com` 及 Google 广告域名 | IP、UA、页面 URL、广告位/客户端 ID | 广告位缺失或空白，正文正常；延迟模式可重试 | 关闭自动广告与广告位开关并清空客户端 ID |
| Fediverse 实例列表（构建期） | 分享页输入建议；`fetchFediverseInstances` | 仅 Hugo 构建期，不发送访客数据 | 构建时向观察站发送固定 GraphQL POST；若站点 `data/fediverse_instances.toml` 存在 `[[meme.domains]]` 则优先使用本地列表，不发远程请求 | 默认 `api.fediverse.observer`；本地输入时无外部请求 | 静态查询文本，不含访客信息 | 构建警告并回退内置域名列表；本地输入优先 | 关闭 `fetchFediverseInstances` 或提供本地 `data/fediverse_instances.toml` |

## 3. 内容安全与延迟加载

- **Google Analytics**：只支持 GA4 `gtag`。`trackingCodeType = "analytics"`、`trackingID` 以 `UA-` 开头或缺少合法 `G-` 衡量 ID 时，构建输出一次迁移警告，不发送旧请求、不自动猜测新 ID。有效配置每个页面只发出一次 `gtag('config', id)`。
- **评论失败恢复**：Giscus、Utterances、Disqus、Valine、Remark42 的加载逻辑集中在 `assets/ts/comments.ts` 与 `assets/ts/lib/third-party.ts`。自动或手动触发都只初始化一次；单个服务失败时显示提示与“重试”按钮，成功服务不会重复加载，其他页面功能不受影响。
- **统计/广告延迟模式**：设置 `lazyLoadThirdParty = true` 后，Google Analytics、Yandex.Metrika、Busuanzi、AdSense 不输出任何服务脚本、预连接或像素；页面只输出一个加载按钮与状态区域。点击后才请求并初始化，失败显示重试，已成功服务不会重复初始化。评论仍由 `autoLoadComments` 控制自动或点击加载。
- **默认第三方完整性校验**：`enableThirdPartySRI = true` 时，对 `data/dependencies.toml` 中可固定字节的 npm 资源（除服务商动态脚本）输出/传递 `integrity="sha384-..."` 与 `crossorigin="anonymous"`。静态标签与动态加载器都校验。若站点改写某资源 URL（`params.lib.host` 或 `params.lib.path`），必须在 `[params.lib.integrity]` 为该资源键显式提供匹配摘要，或写 `"none"` 明确退出该资源的校验，否则构建失败；不会沿用未经验证的默认摘要。服务商动态脚本（`giscus`、`utterances`、`busuanzi`）、CSS 引用的嵌套字体/动态分块和后续 iframe 请求不在清单覆盖范围内，需要单独评估。更新包版本或路径后应同步更新并核验 `data/third_party_integrity.toml`。
- **基线边界**：包版本与摘要校验不提升全站浏览器门槛。详见 [升级决定记录](third-party-upgrade-decisions.md)。

## 4. 仅同源示例

[`config-examples/same-origin/config.toml`](../config-examples/same-origin/config.toml) 提供可复制的仅同源配置：

- 使用系统字体（`fontsLink = ""`），同时保留主题自带本地 `/fonts/glyph-correction.woff2` 以覆盖 CSS 引用的字体。
- `params.lib.host = "/"`，`clipboard`、`lunr`、`katex*` 全部指向本地 `vendor/` 路径；缺失本地文件时只发生本站 404，不会回退到公共 CDN。
- 关闭评论、统计、广告、Algolia、即时预取远程能力与 `fetchFediverseInstances`；构建期远程数据可用本地 `data/fediverse_instances.toml` 替代。
- MathJax 默认保持关闭；如需在仅同源站点启用，除 `mathjax@4.1.3` 完整包外，还需把 `@mathjax/mathjax-newcm-font@4.1.3` 与 `@mathjax/mathjax-mhchem-font-extension@4.1.3` 分别复制到 `static/vendor/mathjax/fonts/mathjax-newcm-font/` 与 `static/vendor/mathjax/fonts/mathjax-mhchem-font-extension/`。主题会对同源 MathJax 脚本自动设置 `loader.paths.fonts` 指向脚本目录下的 `fonts/`，也可用 `params.mathjaxFontsPath` 显式覆盖。
- 使用前从清单固定版本的 npm 包复制必需文件到 `static/vendor/`：
  - `katex@0.19.1/dist/` → `static/vendor/katex/`（含 CSS 引用的 `fonts/`）
  - `lunr@2.3.9/lunr.min.js` → `static/vendor/lunr/lunr.min.js`
  - `clipboard-polyfill@2.8.6/dist/clipboard-polyfill.js` → `static/vendor/clipboard-polyfill/`
- `enableThirdPartySRI` 在该示例中显式关闭；若要开启，需为本地改写后的每个资源在 `[params.lib.integrity]` 提供匹配摘要或 `"none"`。
