# `mathjax.ts` 契约

## 职责

在浏览器端加载 MathJax 4 并排版页面公式，同时支持本地/同源部署与上游 CDN 部署的字体路径选择。配置由 `layouts/partials/third-party/mathjax.html` 输出到 `#mathjax-config`。

## 配置与加载流程

- 配置字段：`src`（必填入口 URL）、`integrity`（可选 SRI）、`disableMenu`（关闭右键菜单）、`fonts`（可选字体基础路径）。
- `initMathJax()` 在 DOM 就绪后执行；`src` 缺失或非字符串时直接返回。
- 若 `window.MathJax` 不存在，先写入配置再动态加载入口：
  - `loader.load: ["[tex]/mhchem"]`，`tex.packages["[+]"]: ["mhchem"]`，启用 `$` 行内数学与 `tags: "ams"`。
  - `disableMenu = true` 时写入 `options.renderActions.addMenu = [0, "", ""]` 关闭菜单。
  - 字体路径解析：`fonts` 显式非空时以其相对当前页解析；否则当 `src` 与当前页面同源时指向脚本 URL 同目录的 `fonts/`；外部 CDN 入口不设置覆盖，沿用 MathJax 4 上游字体包路径。
- 加载完成后等待 `startup.promise`（若存在），优先调用 `typesetPromise()`，否则退回 `typeset()`。已存在运行时只执行 `texReset()` 与重新排版，不重复加载入口。
- 动态脚本通过 `loadExternalScript()` 携带 `integrity` 与 `crossOrigin: "anonymous"`；不覆盖 MathJax 自己加载的扩展与字体请求。

## 失败边界与部署事实

- 入口、字体或扩展加载失败时记录 `Could not initialize MathJax`，不抛出到全局；原始 TeX 仍以文本可读，无自动重试。
- MathJax 4 的 `mathjax` npm 包不包含字体包。同源部署需在脚本目录的 `fonts/` 下提供 `mathjax-newcm-font` 与 `mathjax-mhchem-font-extension` 对应目录，或用 `params.mathjaxFontsPath` 显式指定基础路径。缺失时产生同源 404 并进入上述失败路径。
