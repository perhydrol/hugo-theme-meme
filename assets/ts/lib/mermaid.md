# `lib/mermaid.ts` 契约

## 职责

集中 Mermaid 图表的源码保存、容器转换、配置生成与主题切换重绘逻辑，供 `assets/ts/mermaid.ts` 首次初始化与 `assets/ts/dark-mode.ts` 重绘共用。

## 数据流与不变量

1. `prepareMermaidDiagrams()` 把 Hugo 输出的 `.language-mermaid` 代码块替换为 `div.mermaid`。源码只通过 `textContent` 写入，不解析为 HTML；首次写入同时保存在 `data-graph` 属性。
2. 对已存在但未标记 `data-processed` 的 `.mermaid` 节点，从 `data-graph` 恢复文本，保证重复初始化不会丢失原始源码。
3. `createMermaidConfiguration(theme)` 使用 `startOnLoad: false`、`securityLevel: "strict"`，关闭 `flowchart.useMaxWidth` 并启用 `htmlLabels`。所有节点文本由 Mermaid 以严格模式处理。
4. `runMermaid()` 读取全局 `window.mermaid` 与 `window.mermaidConfig`。缺少任一项时返回 `false`，由调用方决定是否报错；存在时调用 `initialize`，优先 `run()` 并兼容旧版 `init()`。异步失败的 Promise 被捕获并记录控制台错误，不成为未处理拒绝；同步异常同样被捕获。
5. `redrawMermaid(theme)` 对每个 `.mermaid` 从 `data-graph` 取回源码，清除 `data-processed`，写入原文本，再更新配置主题并重新调用 `runMermaid()`。快速连续切换时以最后一次配置为准，源码保持为最初文本。

## 初始化与失败边界

- `initMermaidPage()` 解析 `#mermaid-config` JSON；字段缺失时回退到 `default`/`dark` 主题、`light` 初始主题与不跟随当前主题。
- 配置损坏只记录控制台错误并返回；Mermaid 脚本缺失时记录 `Mermaid is not available; diagrams were not rendered.`，原始源码仍保留为可读文本。
- 外部脚本标签、SRI 与版本选择由 `layouts/partials/third-party/mermaid.html` 与 `data/dependencies.toml` 决定，本模块不发起加载请求。
