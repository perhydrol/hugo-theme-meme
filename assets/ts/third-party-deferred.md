# `third-party-deferred.ts` 契约

## 职责

实现统计与广告的交互后加载模式（`lazyLoadThirdParty = true`）：触发前不连接服务商，点击后只初始化一次，失败显示提示并允许仅重试失败项。配置来自 `#third-party-deferred-config` JSON 与 `#third-party-load-button`/`#third-party-status` 节点。

## 输入配置

- 顶层 `services` 数组：每项要求非空字符串 `kind` 与 `src`；支持可选 `id`、`client`、`autoAds`、`adUnits`。无效条目被忽略，全部无效或缺少按钮/状态节点时直接返回。
- `strings`：`loading`、`failed`、`retry` 缺失时使用英文默认文案。
- 支持的 `kind`：`google-analytics`、`yandex-metrika`、`adsense`。

## 状态机与顺序

- 每个服务项维护 `loaded` 与 `initialized`。
- 首次点击或重试时，`loadPending()` 只处理 `loaded === false` 的项；存在进行中的加载时忽略重复点击。按钮在加载期间禁用，状态区域显示加载中。
- 初始化队列在加载脚本前只执行一次：GA 建立 `dataLayer`/`gtag` 队列并发送 `js` 与 `config`；Yandex 建立兼容队列并发送 `init`；AdSense 先确保 `adsbygoogle` 队列存在。顺序保证服务商脚本执行时队列已就绪。
- 脚本经 `loadExternalScript({ parent: document.head })` 加载后，AdSense 追加自动广告与广告位队列项。服务商动态脚本不在清单完整性覆盖范围内。
- 使用 `Promise.allSettled` 并行加载：成功项永久标记 `loaded`，失败项保持未加载并记录控制台错误。任一失败显示错误与重试按钮；重试只重新请求失败项，已经成功初始化的服务不会重复初始化。全部成功时隐藏按钮并清空状态。
- 初始化标记在加载前设置，因此同一页面生命周期内不会对同一服务重复发送初始化指令。
