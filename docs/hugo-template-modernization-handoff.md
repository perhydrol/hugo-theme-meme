# MemE 第八阶段：Hugo 模板架构现代化交付报告

日期：2026-12-24。实际开工基线：`76ea192`；Hugo 源码核对版本：`0.173.0`（`C:\Users\hydrogen\Downloads\hugo-release-0.173.0`）。本阶段不改变公开 URL、配置/内容格式、页面结构、脚本依赖 DOM、搜索索引或订阅输出格式，不新增全局 Markdown Render Hooks，不引入 Node.js 构建依赖。

## 1. 交付摘要与提交

| 提交 | 内容 |
| --- | --- |
| `e3ba241` | `test(templates): freeze structural output and lookup baseline`：结构化输出基线、查找标记、覆盖/自定义扩展/列表/搜索/订阅/Render Hooks 测试 |
| `d94148a` | `docs(templates): document Hugo 0.173 lookup and override matrix`：查找与覆盖对照表 |
| `3ae7ce8` | `refactor(templates): replace page scratch accumulators with local state`：列表、归档、内容、分享、树状栏目/分类改为局部变量/返回值 |
| `bcb2433` | `refactor(templates): drop unreachable pre-0.173 data branches`：移除 `site-data`/语言辅助模板中低于最低版本的兼容分支 |
| `c1ff28e` | `refactor(templates): isolate search and feed page selection`：共享搜索/订阅选页逻辑，修复嵌套栏目路径分隔符 |
| `0b97c65` | `fix(templates): remove shared scratch flag leaking fedishare script`：消除 `fedishare_page` 跨页面共享状态污染 |
| 最终文档提交 | 本交付报告与测试说明更新 |

查找对照表见 [template-lookup.md](template-lookup.md)。

## 2. 对照表与站点覆盖结论

- Hugo `0.173.0` 实测：首页 `index.html`、文章 `_default/single.html`、栏目/词条 `_default/list.html`、分类集合 `taxonomy/category.terms.html`、标签集合 `taxonomy/tag.terms.html`、兜底分类法 `taxonomy/terms.html`、404 `404.html`、搜索 JSON `index.searchindex.json`、Algolia JSON `index.algolia.json`、RSS `index.sectionsrss.xml`、Atom `index.sectionsatom.xml`。
- 六个 `layouts/partials/custom/` 扩展入口均只出现一次，文章页顺序为：`head` → `header` → `post-meta` → `content` → `footer` → `script`。普通局部模板覆盖（`partials/utils/icon.html`）和完整页面模板覆盖（`_default/single.html` 等）均优先于主题。
- 对照实验确认：若把主题的 `_default/single.html` 改名为 `page.html`，站点旧路径 `layouts/single.html` 会输给主题的 `page.html`，因此本阶段**不移动**模板目录或文件路径，也不复制两套实现。分类/标签专用模板保留，`taxonomy/terms.html` 继续作为其他分类法及删去专用模板后的兜底。

## 3. 组件接口与状态审计

- 页面编排层（`pages/post.html`、`pages/home-*.html`、`pages/taxonomy.html` 等）继续接收完整页面对象，保持既有站点部分模板覆写上下文。
- 列表/归档/搜索/订阅辅助模板只读取所需站点配置并返回页面集合或派生值；树状栏目遍历改为递归返回 `dict "sections" ... "pages" ...`。
- 自定义扩展入口上下文保持不变：`custom/head|header|post-meta|footer|script.html` 接收当前页面对象；`custom/content.html` 接收 `dict "$" page "Content" content`。
- 已移除全部页面共享 `.Scratch` 写入：
  - `.Scratch` 在列表、Algolia 索引、RSS/Atom、`utils/content.html`、`post-meta.html`、`post-nav.html`、`post-share.html`、`tree-categories.html`、`tree-sections.html` 中已替换为局部变量、`newScratch` 之外的返回值或局部集合。
  - `post-share.html` 的标签串使用局部字符串累加，不再使用 `newScratch`。
- 剩余 `.Scratch` 仅一处只读兼容入口：`partials/head.html` 的 `share_page`。
  - 键名：`share_page`；主题内无写入者。
  - 所有权/初始化：保留给站点自定义模板在调用 `head.html` 之前写入（历史兼容）。
  - 读取时机：HTML `<head>` 中 canonical/robots 判定；为真时抑制 canonical 并输出 `robots noindex,nofollow`。
  - 输出边界：仅影响 HTML head，不用于搜索或订阅输出。
- 已移除原 `fedishare_page` 共享键：它由 `components/fedishare.html` 在渲染 Fediverse 分享页资源时写入首页页面 Scratch，期间并发渲染的首页分页页面会误用 Fedishare 脚本。现改为 `head.html` 通过 `templates.Current.Ancestors` 判断当前调用链是否来自 `_partials/components/fedishare.html`，无页面共享状态写入。

## 4. 结构化输出差异

- `tests/fixtures/template-baseline.json` 保存了固定样站的结构化基线：相对输出路径、重定向、canonical/hreflang、head 元数据、脚本文本与顺序、正文 token 序列（`pre` 内空白保留）、重复 ID 检查、JSON 解析结果、XML 解析结果与 CSS/JS 指纹摘要。
- 除一项已解释修复外，重构前后结构化差异为空。
- **已解释修复 1（跨页面状态污染）**：基线样站 `page/2/index.html` 在旧实现下被写入 Fedishare 独立脚本 `/js/fedishare.min.<hash>.js`，缺少主包与该页应加载的搜索脚本。原因是并发渲染时首页 Scratch 的 `fedishare_page` 泄漏到分页页。修复后该页恢复为正常脚本顺序（lunr → algolia → instantsearch → 主包），`fedishare.html` 仍只加载 Fedishare 脚本。
- **已解释修复 2（嵌套栏目路径）**：Windows 下 `.File.Dir` 使用反斜杠，RSS/Atom/`post-meta.html`/`minimal-footer.html` 直接按 `/` 分割导致嵌套栏目只生成一个含反斜杠的分类项。现统一替换为 `/` 后分割；Linux 下输出不变，样站 `posts/guides/deep/guide/` 生成 `posts`、`guides`、`deep` 三个栏目分类。
- 搜索索引：本地索引仍输出纯文本 `content`/`subtitle`/`description`，Algolia 索引保持 HTML 字段与既有字段集合；共享选页仅抽取两处完全相同的 `mainSections` 过滤，选页顺序与字段不变。
- RSS/Atom：共享 `feed-pages.html` 只抽取相同的主栏目过滤与 `services.rss.limit`；嵌套栏目、绝对链接、唯一 GUID/ID、空站/单篇/多语言子路径与页尾渲染均有断言。
- Render Hooks：本阶段交付时主题没有 `layouts/_markup`，站点自定义 link/image 钩子在正文 HTML 与 Algolia HTML 中生效，本地搜索纯文本不包含标签属性；后续 Render Hooks 迁移与当前覆盖/边界契约见 [render-hooks.md](render-hooks.md)。

## 5. 缓存评估与性能记录

环境：Windows 10 IoT Enterprise LTSC `10.0.19044` x64；Hugo `v0.173.0-25edd77351ed79b7d1d576d192f449f2f7d6bd59 windows/amd64`；Dart Sass `2.3.0`；固定种子 `12345` 生成 100/1,000 篇样站（不入库）。

- `--templateMetrics --templateMetricsHints` 仅用于定位候选（1000 篇基线：`single.html`、`pages/post.html`、`head.html`、`utils/icon.html` 累计最高；icon 47,505 次调用约 37.44s 累计、`style.html` 约 98% 命中潜力）。测量显示该诊断开关本身会放大调用开销，因此不用于正式收益结论。
- 候选缓存设计与全部输入：
  - `utils/icon.html`：输入为 `name`、`class`、站点语言、`hugo.Data.SVG`（经 `utils/site-data.html`）、模板内容。按 `lang + name + class` 设计变体键，内部通过 `partialCached` 渲染固定 SVG 片段。
  - `style.html`：输入为站点语言、站点参数（指纹/SRI/字号等）、SCSS 与自定义 `_custom.scss` 资源、Hugo/Sass 版本。按 `Site.Language.Lang` 设计变体键并在 `head.html` 使用 `partialCached`。
- 正式计时关闭诊断开关，冷构建删除本地 `resources`/`.cache`/`public`，热构建保留 `resources`/`.cache` 并清理输出；同机交替执行：

| 规模 | 模式 | 候选/基线 | 中位数 ms | 范围 ms | 结论 |
| --- | --- | --- | ---: | --- | --- |
| 100 篇（7 次） | 冷 | 基线 | 854.3 | 810.7–938.0 | — |
| 100 篇（7 次） | 冷 | 缓存候选 | 847.1 | 782.6–920.0 | 差异在波动内 |
| 100 篇（7 次） | 热 | 基线 | 878.6 | 819.9–953.2 | — |
| 100 篇（7 次） | 热 | 缓存候选 | 835.0 | 811.7–910.6 | 范围重叠 |
| 1,000 篇（5 次） | 冷 | 基线 | 5011.8 | 4922.4–5196.5 | — |
| 1,000 篇（5 次） | 冷 | 缓存候选 | 4978.7 | 4875.3–5086.1 | 约 -0.7% |
| 1,000 篇（5 次） | 热 | 基线 | 5029.6 | 4954.7–5115.1 | — |
| 1,000 篇（5 次） | 热 | 缓存候选 | 5065.6 | 4921.5–5165.7 | 约 +0.7%，变慢 |

- 早期 3 次预跑（1,000 篇）：冷基线中位数 5254 ms（5205–5359），候选 5138.5 ms（5031–5334）；热基线 5310 ms（5231–5334），候选 5249 ms（5165–5258）。5 次正式重复后收益落入重叠波动范围。
- 决策：按“收益落在波动范围内不保留新增缓存”规则**全部撤回** `icon`/`style` 缓存候选；最终 HEAD 不新增 `partialCached`，不改变热点模板调用次数。`tests/template-modernization.test.mjs` 的基线测试与 Hugo server 增量测试继续覆盖输出与刷新正确性。
- 峰值内存：当前同步子进程计时未采集到可靠子进程峰值内存，列为未验证项。

## 6. 验证记录

- `npm run test:build`（`tests/`，含本阶段 14 条模板用例）：68 / 68 通过。
- `npm run test:browser`：51 / 51 通过。
- 负向验证：临时删除/替换分类模板时标记测试能识别回退与错误命中；`taxonomy/category.terms.html` 被删后分类集合回退到 `taxonomy/terms.html`，不会静默命中通用列表。
- 三语示例配置（`en`、`zh-cn`、`zh-tw`）干净构建通过；新增模板代码不产生新的 Hugo 警告。既有 `pages/home-posts.html` 的 `.Params.summary` 弃用警告在开工基线已存在，未在本阶段改动行为。
- `pnpm typecheck`、`pnpm lint`、`pnpm format:check` 退出码 0。
- 未验证：Chrome 90 / Firefox 90 / Safari 15.0 真机，真实 Firefox/Safari 引擎，子进程峰值内存。
