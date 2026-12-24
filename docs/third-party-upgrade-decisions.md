# 第三方集成升级决定与浏览器基线记录

记录日期：2026-12-24。浏览器基线保持 **Chrome 90、Firefox 90、Safari 15.0**，不因单次升级悄悄提高全站门槛。本机只有 Chrome 159 可实测；以下兼容判断来自上游发布文件、上游浏览器支持声明与本机脚本/浏览器验证，旧浏览器真机未验证的部分明确标注。

## 1. Mermaid

- 基线版本：`8.8.3`，入口 `dist/mermaid.min.js`。
- 调研目标：上游最新发布记录与 npm 稳定版本 `13.0.0`；同时检查 `11.17.2`、`10.9.8` 与 `9.4.3` 的发布文件。
- 首个基线失败点：
  - `10.9.8` 的发布文件直接调用 `structuredClone`（Chrome 98+、Firefox 94+、Safari 15.4+）与 `Object.hasOwn` 调用（Chrome 93+、Firefox 92+、Safari 15.4+），无法满足 Chrome 90 / Firefox 90 / Safari 15.0。
  - `11.x` / `13.x` 的 `dist/mermaid.min.js` 含类静态初始化块 `static { ... }`（Chrome 94+、Firefox 93+），并且更高版本引入更多 ES2022 语法，无法在基线浏览器解析。
- 采用决定：升级到仍满足基线的 **`9.4.3`**（v9 最后一个稳定版本），入口仍为 `dist/mermaid.min.js`。渲染入口与暗色切换共用 `assets/ts/lib/mermaid.ts` 的源码保存/恢复与异步重绘流程；模板只输出 JSON 配置与静态 `defer` 脚本。
- 维护风险：v9 不再收到 v10+ 的安全与功能更新；主题默认开启 `securityLevel: "strict"`，图表源码按纯文本保存与恢复，测试覆盖错误图、快速切换与本地资源。后续若需升级到 v10+，必须先明确提高浏览器基线或提供经过验证的降级/转译路径，不能静默提高门槛。
- 未验证范围：Chrome 90/Firefox 90/Safari 15.0 真机；本机浏览器实测使用 Chrome 159 与本地/真实包资源。

## 2. MathJax

- 基线版本：`3.1.2`，入口 `es5/tex-mml-chtml.js`。
- 采用版本：`4.1.3`，入口改为包根 `tex-mml-chtml.js`（v4 起不再需要 `/es5` 目录）。
- 基线判断：发布文件使用可选链/空值合并（Chrome 80+、Firefox 74+、Safari 13.1+），并在运行时提供 `Object.hasOwn` 兼容回退；无类静态块。符合基线。
- 适配内容：`assets/ts/mathjax.ts` 在加载入口前写入 `window.MathJax` 配置（保留 `tex/mhchem`、`inlineMath`、`tags: "ams"` 与 `disableMathJaxMenu` 菜单开关），加载后等待 `startup.promise` 并异步执行 `typesetPromise`/`typeset`；动态加载器携带可选 SRI 与 `crossorigin="anonymous"`。同源入口自动把 `loader.paths.fonts` 指向脚本目录的 `fonts/`，外部 CDN 入口保留上游字体包路径，`params.mathjaxFontsPath` 可显式覆盖。
- 验收覆盖：行内/独立公式、AMS 编号、mhchem、菜单开关、长公式、缺失字体/错误恢复，以及本地离线部署。批量脚本安装 `mathjax@4.1.3` 时不会自动带入 v4 的字体包；离线部署还需复制 `@mathjax/mathjax-newcm-font@4.1.3` 与 `@mathjax/mathjax-mhchem-font-extension@4.1.3` 到 `vendor/mathjax/fonts/` 下对应目录。真实浏览器用例验证了本地字体与 mhchem 扩展请求且无外部请求或 404。
- 未验证范围：旧浏览器真机、全部 MathJax 扩展组合；字体包缺失时按初始化失败记录控制台错误并保留原始 TeX。

## 3. Algolia / InstantSearch

- 决定：**保留** Algolia 托管搜索集成，并升级到 `instantsearch.js@5.0.1` + `algoliasearch@5.68.0`。
- 上游浏览器支持声明：InstantSearch.js 5.0.1 README 声明支持 Chrome 87+、Firefox 78+、Safari 14+，满足 Chrome 90 / Firefox 90 / Safari 15.0 基线。
- 适配内容：发布文件入口改为 `dist/instantsearch.production.min.js`，并新增官方 `algoliasearch@5.68.0` UMD 客户端（`dist/algoliasearch.umd.js`）。`assets/ts/algolia-search.ts` 按 v5 要求创建 `searchClient` 后传入 `{ searchClient, indexName }`，使用 `addWidgets`（旧实现回退 `addWidget`），保留输入触发、空结果、失败隔离与导航收起。只应使用公开搜索所需的受限 API Key（搜索专用 Key），不要把 Admin/写入 Key 写入站点配置。
- 迁移路径：不需要托管搜索的站点可关闭 `enableAlgoliaSearch` 并启用 `enableLunrSearch`，使用 Hugo 生成的同源 `search.json`；该迁移不自动导入 Algolia 云端索引。
- 未验证范围：真实 Algolia 付费服务与真实密钥；成功、单条、空结果、慢/拒绝、失败恢复与双搜索共存由受控替身验证，未向生产统计/搜索端点发送测试事件。

## 4. 回退约束

- 按服务回退资源清单、模板与适配代码后，必须复测仅同源样例与旧配置。
- 任何回退都不得重新输出 Gitalk 密钥、复用已撤销凭据或覆盖评论备份；无法安全恢复的服务保持关闭，正文和其他功能继续可用。
- 评论服务（Giscus/Utterances/Disqus/Valine/Remark42）与统计/广告的延迟加载、失败重试与迁移原因分别记录在 [第三方服务参考表](third-party-services.md)、[Valine 迁移指南](valine-migration.md) 与 [Gitalk 移除指南](gitalk-migration.md)。
