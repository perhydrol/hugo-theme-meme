# `post-widgets.ts` 契约

## 职责

负责文章页的两类按需小部件：medium-zoom 图片缩放与分享二维码生成。DOM 就绪后并行启动，二者互不阻塞、互不影响。

## medium-zoom

- 读取 `#medium-zoom-config`：`src` 必填，`integrity` 可选。
- 全局 `mediumZoom` 不存在时通过 `loadExternalScript()` 加载（带 SRI 与匿名跨域）；已存在则复用。
- 仅对 `.post-body img` 中父元素不是 `<a>` 的图片初始化，避免把链接内图片当作可缩放目标。背景色使用主题 CSS 自定义属性。
- 加载失败或全局构造函数缺失时记录 `Could not initialize medium-zoom`；图片仍按原样显示，不重试。

## 二维码

- 读取 `#qrcode-config` 的 `data` 与目标节点 `#qrcode-img`；缺失时静默返回。
- 使用页面已通过静态 `defer` 脚本加载的全局 `qrcode`：要求构造函数与 `stringToBytesFuncs` 存在，优先设置 `UTF-8` 字节编码器，然后 `qrcode(0, "L")`、`addData(data)`、`make()`。
- 生成图片时先创建 `<img>` 再设置 `src = qr.createDataURL()` 与空 `alt`，用 `replaceChildren` 替换目标内容；不拼接源码字符串到 HTML。
- 库缺失记录 `qrcode-generator is not available`，生成异常记录 `Could not render the QR code`，不阻断分享区其他按钮。

## 构建集成

`main.ts` 仅在 `MEME_ENABLE_MEDIUM_ZOOM || MEME_ENABLE_QRCODE` 时调用 `initPostWidgets()`；对应脚本标签与配置节点由模板按功能开关输出。
