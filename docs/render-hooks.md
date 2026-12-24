# Markdown Render Hooks 契约

主题在 `layouts/_markup/` 提供三个 Render Hooks，接管 Markdown 生成元素的主要输出。站点同名文件 `layouts/_markup/render-*.html` 会完整覆盖主题钩子；钩子被覆盖后，主题的正文后处理不再补回这些属性或装饰。

## 1. 钩子与配置

| 钩子 | 输出 | 配置与边界 |
| --- | --- | --- |
| `render-heading.html` | 输出 `h1` 到 `h6`，保留 `.Anchor` 作为 `id`，其余 `.Attributes` 经 `safeHTMLAttr` 转义输出 | 标题链接与锚点仍受 `enableTOC`/页面 `toc`、`linkHeadingsToTOC`、`enableHeadingsAnchor`/页面 `anchor`、`headingsOpt`、`anchorIcon`/`anchorSymbol`、`enableAnchorLink` 控制；`headingsOpt` 仍按正则形式匹配标题级别。锚点图标内联 SVG 的路径空白会规范为逗号，避免 Hugo 自动摘要把路径坐标计入词数 |
| `render-link.html` | 输出 `a`，保留 `.Title` 与 `.Attributes` | `http://`、`https://` 链接在 `hrefTargetBlank` 为真时增加 `target="_blank"`、`rel="noopener"`；链接已显式提供 `target`/`rel` 时不再重复添加 |
| `render-image.html` | 输出 `img`，保留 `.Title` 与 `.Attributes` | `enableCaption` 为真且存在标题时追加 `<span class="caption">` 与 `captionPrefix`；不新增图片处理管线，不输出 `srcset`、WebP/AVIF 或尺寸属性 |

`markdownify`、`RenderString`、`.Content` 与 `.Summary` 都会执行这些钩子，因此站点自定义钩子在正文 HTML、Algolia HTML 字段和订阅内容中同样生效；本地搜索继续使用纯文本索引。

## 2. 自动摘要兼容

自动摘要由 Hugo 基于渲染后的内容生成，会包含钩子输出。`partials/utils/summary.html` 在返回前移除主题自己的标题锚点、TOC 标题链接和图片说明装饰，`layouts/index.algolia.json` 的 `summary` 字段复用该 partial，避免首页摘要和搜索摘要出现页面专属锚点。正文 `.Content` 保留完整钩子输出。

## 3. 仍由后处理完成的转换

以下转换没有对应 Hugo Render Hook 或依赖正文后处理，继续位于 `partials/utils/content.html` 与 `partials/utils/markdownify.html`：

- 中文强调点 `..文字..`、首字下沉及 `<hr>` 后首字下沉、段落缩进、脚注方括号/返回图标/图片脚注、视频说明、响应式表格包装、图片与视频托管域名改写、`custom/content.html` 入口。
- 订阅路径的 `make-links-absolute.html` 与 TOC 的 `utils/toc.html` 属性改写。

边界：Markdown 语法生成的标题、链接和图片走 Render Hooks；正文中手写的原始 HTML 标签（如 `<a href="...">`、`<img>`、`<h2>`）不受钩子改写，保持作者输出的原始属性。站点需要自定义原始 HTML 行为时应使用自定义模板或脚本。

## 4. 回归保护

- `tests/template-modernization.test.mjs` 的“render hooks cover headings, links and images while regex-only transforms stay”覆盖默认与关闭开关、页面参数、脚注、表格、首字下沉、强调点、说明文字与摘要清理。
- 同文件的“site render hooks override theme render hooks”验证站点同名钩子优先于主题钩子，并继续出现在 Algolia HTML 字段中。
- 固定结构化基线 `tests/fixtures/template-baseline.json` 记录标题、链接、图片、订阅与 Algolia 字段的最终输出。
