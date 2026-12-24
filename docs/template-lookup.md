# MemE 模板查找与站点覆盖对照表

基线：Hugo `0.173.0`（源码 `tpl/tplimpl/templatestore.go`、`templatedescriptor.go`、`legacy.go`），仓库实测标记通过 `tests/template-modernization.test.mjs` 的查找用例固定。站点可通过同路径覆盖主题模板；本阶段不移动模板路径，以免改变既有站点的覆盖优先级。

## 1. 默认命中

| 页面 / 产物 | `Kind` | 输出格式 | 主题模板 | 基础布局 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 首页 HTML | `home` | `HTML` | `layouts/index.html` | `layouts/_default/baseof.html` | 旧名 `index.html` 被 Hugo 映射为 home |
| 普通文章 | `page` | `HTML` | `layouts/_default/single.html` | `layouts/_default/baseof.html` | 所有非首页、非列表的普通页面，包括 `about/index.md` |
| 栏目列表 | `section` | `HTML` | `layouts/_default/list.html` | `layouts/_default/baseof.html` | 含嵌套栏目 `posts/guides/`；有 `.Content` 时改走正文排版 |
| 空栏目 | `section` | `HTML` | `layouts/_default/list.html` | `layouts/_default/baseof.html` | 无文章时不输出年份/月份节点 |
| 分类集合 | `taxonomy` | `HTML` | `layouts/taxonomy/category.terms.html` | `layouts/_default/baseof.html` | 路径 `taxonomy/category.terms.html` 的旧映射目标为分类集合 |
| 单个分类 | `term` | `HTML` | `layouts/_default/list.html` | `layouts/_default/baseof.html` | 分类词条页面与标签词条共用通用列表模板 |
| 标签集合 | `taxonomy` | `HTML` | `layouts/taxonomy/tag.terms.html` | `layouts/_default/baseof.html` | `enableTagCloud` 时走词云，否则走通用分类法列表 |
| 单个标签 | `term` | `HTML` | `layouts/_default/list.html` | `layouts/_default/baseof.html` | 与单个分类相同 |
| 其他/自定义分类法集合 | `taxonomy` | `HTML` | `layouts/taxonomy/terms.html` | `layouts/_default/baseof.html` | 删除 `taxonomy/category.terms.html` 后分类集合也回退到此模板 |
| 归档栏目 | `section` | `HTML` | `layouts/_default/list.html` | `layouts/_default/baseof.html` | `Section == "archives"` 时收集 `mainSections` 全部文章 |
| 404 | `404` | `HTML` | `layouts/404.html` | 无（独立文档） | 不加载主题脚本，仅样式与 head 元数据 |
| 搜索索引 | `home` | `SearchIndex` | `layouts/index.searchindex.json` | 无 | `outputFormats.SearchIndex` |
| Algolia 索引 | `home` | `Algolia` | `layouts/index.algolia.json` | 无 | 需在 `[outputs].home` 启用 `Algolia` |
| RSS | `home` | `SectionsRSS` | `layouts/index.sectionsrss.xml` | 无 | `outputFormats.SectionsRSS` |
| Atom | `home` | `SectionsAtom` | `layouts/index.sectionsatom.xml` | 无 | `outputFormats.SectionsAtom` |
| 旧文章别名 | `page` | `HTML` | Hugo 内建 alias 模板 | 无 | 由 front matter `aliases` 生成重定向页 |

`layouts/section/categories.html` 只会在站点存在同名内容栏目时通过 `section/categories` 旧映射命中；本阶段样站没有该栏目，因此保留它以维持历史行为，不参与分类法页面。

## 2. 站点覆盖路径

站点与主题使用同一查找描述符，站点同路径文件优先于主题文件，并且每个目标只渲染一次。

| 目标 | 站点覆盖路径 | 回归测试断言 |
| --- | --- | --- |
| 首页 | `layouts/index.html` | `SITE_INDEX_OVERRIDE` |
| 文章 | `layouts/_default/single.html` | `SITE_SINGLE_OVERRIDE[...]` |
| 列表与词条 | `layouts/_default/list.html` | `SITE_LIST_OVERRIDE[section:...]` |
| 分类集合 / 标签集合 | `layouts/taxonomy/category.terms.html`、`layouts/taxonomy/tag.terms.html` | 各自覆盖标记 |
| 404 | `layouts/404.html` | `SITE_404_OVERRIDE` |
| 搜索 JSON / RSS | `layouts/index.searchindex.json`、`layouts/index.sectionsrss.xml` | 覆盖标记 |
| 普通局部模板 | `layouts/partials/utils/icon.html` | `HOC_ICON[...]` |
| 完整页面模板 | 任意上述页面路径，如 `layouts/_default/single.html` | 站点的完整页面覆盖优先于主题模板 |
| Render Hooks | `layouts/_markup/render-heading.html`、`render-image.html`、`render-link.html` | 站点同名钩子完整覆盖主题钩子，契约与边界见 [render-hooks.md](render-hooks.md) |

## 3. 六个站点扩展入口

`layouts/partials/custom/` 下的文件由主题固定调用，站点同名文件覆盖。实测单个文章页上各出现一次，顺序如下：

| 入口 | 接收上下文 | 调用位置 | 文章页顺序 |
| --- | --- | --- | --- |
| `custom/head.html` | 当前页面对象 | `partials/head.html` 末尾 | 1 |
| `custom/header.html` | 当前页面对象 | `partials/header.html` 的 flex 页头内 | 2 |
| `custom/post-meta.html` | 当前页面对象 | `partials/components/post-meta.html` 末尾 | 3 |
| `custom/content.html` | `dict "$" page "Content" content` | `partials/utils/content.html` 末尾 | 4 |
| `custom/footer.html` | 当前页面对象 | `partials/footer.html` 末尾 | 5 |
| `custom/script.html` | 当前页面对象 | `partials/third-party/script.html` 末尾，由 `baseof.html` 渲染 | 6 |

首页及其他页面不会调用 `custom/content.html`、`custom/post-meta.html`（首页仅在启用首页文章元数据时调用 `post-meta.html`）；脚本入口只在非 404 且渲染 `baseof.html` 的页面执行。

## 4. 为什么不把旧路径改为新命名

- 实测在 Hugo `0.173.0` 中，站点 `layouts/single.html` 可以覆盖主题当前 `_default/single.html`，但主题若改名为 `page.html`，该站点旧路径会输给主题的 `page.html`（`page` 的 kind 权重高于旧 `single` 别名），导致大量旧站点覆盖失效。
- 当前 `_default/list.html` 同时服务栏目与词条，且输出完全由 `.Kind` 区分；拆成 `section.html` 和 `term.html` 会复制实现并改变站点 `layouts/_default/list.html` 的覆盖关系。
- 分类/标签集合已有专用模板，并保留 `taxonomy/terms.html` 作为其他分类法及兜底入口，未发现需要迁移才能解决的歧义。
- 因此本阶段只补充自动化对照和回归，不移动模板目录，也不复制两套实现。
