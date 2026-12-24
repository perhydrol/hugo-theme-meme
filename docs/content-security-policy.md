# 内容安全策略（CSP）响应头示例

这些示例来自主题实际请求清单（见 [第三方服务参考表](third-party-services.md)），只应作为站点模板，**不能对所有站点强制套用同一策略**。先以 `Content-Security-Policy-Report-Only` 在测试服务器观察报告，再切换为强制 `Content-Security-Policy` 并验证导航、搜索、主题切换、评论、分享、字体与公式渲染。

## 1. 仅同源基线（配合 `config-examples/same-origin`）

同源样例不加载外部脚本、样式、字体、统计或广告。主题仍包含内联脚本（例如 `custom.js` 模板输出、部分配置 JSON、Service Worker 注册与扩展点 `custom/script.html`），因此静态页面不能使用固定 nonce 或 `unsafe-inline` 完全替代；下面的基线保留必要的内联脚本例外，并把网络来源限制为 `'self'`：

```http
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'
```

调整说明：

- 若站点彻底关闭内联扩展点且确认没有内联脚本，可移除 `'unsafe-inline'`；不要把固定 nonce 写入静态 HTML。
- `img-src data:` 用于二维码与部分主题图标；如站点禁用相关功能可收紧。
- Hugo 生成的 `style` 属性与内联样式（如响应式/表头相关）通常需要 `style-src 'unsafe-inline'`；如站点改用本地 CSP hash/自定义模板可进一步收紧。
- 本地部署的 KaTeX/MathJax 字体和脚本仍在 `'self'` 内；如果配置了 `baseURL` 子路径，保持同源即可。

## 2. 选定服务示例（按实际启用项裁剪）

以下示例以 `cdn.jsdelivr.net` 托管第三方库、Giscus 评论、GA4 与同源字体为例；不要复制未启用服务的域名。报告模式先验证，再切换为强制模式：

```http
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://giscus.app https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https://cdn.jsdelivr.net https://giscus.app https://*.google-analytics.com; font-src 'self' https://cdn.jsdelivr.net; connect-src 'self' https://www.google-analytics.com https://*.algolia.net; frame-src https://giscus.app; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'
```

按启用项补充或删除：

| 功能 | 需要补充的来源 | 备注 |
| --- | --- | --- |
| Google Fonts | `style-src https://fonts.googleapis.com`、`font-src https://fonts.gstatic.com` | 或改为本地 WOFF2/系统字体（推荐用于仅同源） |
| KaTeX 字体 | `font-src https://cdn.jsdelivr.net` 或本地 `'self'` | CSS 引用的字体按样式 URL 解析；若覆盖路径为本站则 `'self'` 足够 |
| MathJax 4 | `script-src https://cdn.jsdelivr.net`（若从同源包根加载则 `'self'`）；CDN 字体还需 `font-src https://cdn.jsdelivr.net` | 动态扩展与 mhchem 字体包可能继续从 `[fonts]` 路径加载；同源部署时脚本目录的 `fonts/` 属于 `'self'` |
| Giscus | `script-src https://giscus.app`、`frame-src https://giscus.app`、`connect-src https://giscus.app` | iframe 内为独立源，需在 Giscus 侧/GitHub 允许 |
| Utterances | `script-src https://utteranc.es`、`frame-src https://utteranc.es` | iframe 内加载 GitHub 资源不受宿主页面 CSP 完全覆盖 |
| Disqus | `script-src https://<shortname>.disqus.com`、`frame-src https://disqus.com https://<shortname>.disqus.com` | 依实际重定向补充 Disqus 域名 |
| Remark42 | `script-src https://<remark42-host>`、`connect-src https://<remark42-host>`、`frame-src https://<remark42-host>` | 按自托管主机替换 |
| Valine | `script-src https://cdn.jsdelivr.net`、`connect-src` 对应 LeanCloud/自定义 `valineServerURLs` 与 `valineEmojiCDN` | 迁移前核对实际后端；不得只凭域名猜测 |
| Algolia | `script-src https://cdn.jsdelivr.net`、`connect-src https://*.algolia.net` | 可进一步锁定具体 App 子域 |
| Yandex.Metrika | `script-src https://mc.yandex.ru`、`img-src https://mc.yandex.ru` | 延迟模式触发前不会连接 |
| Busuanzi | `script-src https://busuanzi.ibruce.info` | 或替换为本地兼容脚本 |
| Google AdSense | `script-src https://pagead2.googlesyndication.com`、`frame-src`/`img-src`/`connect-src` 按 Google 广告域补充 | 广告网络域名较多，建议仅在启用时列为报告模式观察 |
| X / 其他分享链接 | 不需要在页面加载 CSP 中放行 | 分享是用户点击后的顶层导航，不是页面发起的 `fetch`/iframe |

## 3. 实施步骤

1. 在测试服务器（可扩展 `tests/browser.mjs` 的静态服务器）添加 `Content-Security-Policy-Report-Only` 响应头，收集违规报告；浏览器控制台的 CSP 报告也纳入验证。
2. 修复违规来源后，把策略改为强制 `Content-Security-Policy`，用已启用的每项功能做真实交互验证：导航、菜单、搜索、主题切换、代码复制、评论点击/成功/失败重试、分享区、二维码、KaTeX/MathJax/Mermaid 与延迟统计按钮。
3. 记录仍需要的内联例外（主题内联入口、配置 JSON、`custom/script.html`），优先用本地脚本或外部文件替代；静态页面不得写死 nonce。
4. 为不同站点保留不同策略；不要把这个示例强行注入主题或覆盖站点自己的响应头。
