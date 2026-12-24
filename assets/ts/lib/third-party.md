# `lib/third-party.ts` 契约

## 职责

为动态第三方资源提供不依赖框架的共享加载、配置读取与失败提示原语。评论、KaTeX、MathJax、medium-zoom、复制回退与延迟统计/广告都通过本模块加载外部脚本，避免各处重复实现脚本标签、SRI 和错误处理。

## 接口

- `readJsonConfig(id)`：读取页面中以 `application/json` 输出的配置节点，解析失败时记录控制台错误并返回 `null`，不抛出异常。所有配置只作为数据传递，不拼接为 HTML。
- `loadExternalScript(options)`：创建脚本标签并插入指定父节点（默认 `document.head`）。
  - `src` 必填；`integrity` 非空时同时设置 `integrity` 与默认 `crossorigin="anonymous"`，除非调用方显式提供 `crossOrigin`。
  - 支持 `attributes`、`async`/`defer`、`parent` 与可选 `timeoutMs`。
  - 成功在 `load` 后 resolve；网络错误、SRI 校验失败或超时后移除脚本并 reject。失败路径不会重新插入或绕过完整性属性。
  - 回调只结算一次；超时定时器在成功、失败后清理。
- `createStatusUi(container, strings, onRetry)`：管理共享的加载状态区域：加载中显示提示，失败显示错误文案与“重试”按钮，成功清空并隐藏。重试按钮只绑定一次，点击调用 `onRetry`；不负责去重或加载状态机，由调用方控制单次加载。

## 边界与失败行为

- 模块不判断生产/开发环境，也不记录任何凭据或配置值；模板负责是否输出配置节点。
- 脚本加载失败只产生 reject 与控制台错误，不抛出到全局，调用方决定是否显示重试或保持原始内容可读。
- 服务商动态脚本、嵌套字体与后续 iframe 不在此模块的完整性覆盖范围内。
