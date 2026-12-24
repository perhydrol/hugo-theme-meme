# `mermaid.ts` 入口

## 职责

浏览器主包中的 Mermaid 功能入口：DOM 就绪后调用 `lib/mermaid.ts` 的 `initMermaidPage()`。实际流程、源码保存与重绘契约见 [`lib/mermaid.md`](lib/mermaid.md)。

## 构建集成

`assets/ts/main.ts` 仅在构建期 define `MEME_ENABLE_MERMAID` 为真时引用并调用 `initMermaid()`，关闭 Mermaid 时函数被裁剪。脚本标签与 JSON 配置由 `layouts/partials/third-party/mermaid.html` 输出，样式由主题 SCSS 提供。
