# `katex.ts` 契约

## 职责

按需加载 KaTeX 运行时并排版页面数学与化学公式。资源 URL 及 SRI 摘要由 `layouts/partials/third-party/katex.html` 通过 `#katex-config` JSON 提供，模块本身不包含固定 CDN 地址。

## 流程

1. `initKatex()` 等待 DOM 就绪后读取配置。
2. 配置要求 `core`、`mhchem`、`autoRender` 及各自 `*Integrity` 六个字符串字段；任一缺失或类型错误时直接返回，不加载资源。
3. 若全局 `renderMathInElement` 尚不存在，依次通过 `lib/third-party.ts` 的 `loadExternalScript()` 加载 core、mhchem、auto-render，使用配置中的 `integrity` 与 `crossOrigin: "anonymous"`。任一脚本失败或未发布全局函数时记录 `Could not initialize KaTeX`。
4. 调用 `renderMathInElement(document.body, ...)`，分隔符为 `$$`/`\[` 行间与 `$`/`\(` 行内。CSS 与字体请求由 `<link>` 样式表触发，不在本模块中手动加载。

## 失败与边界

- 加载或渲染失败只记录控制台错误，不抛出到页面；原始公式文本保留在正文中可读。
- 不重试、不自动回退到公共 CDN；本地资源缺失表现为当前源 404。
- 已存在的 `renderMathInElement` 会跳过脚本加载，便于站点覆盖或测试替身注入。
