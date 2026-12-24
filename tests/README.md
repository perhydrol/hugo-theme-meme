# 依赖现代化本地实验与回归测试

这套测试只在本机运行，不依赖 GitHub Actions，也不会修改 `.github/workflows/ci.yml`。

## 环境要求

- Node.js 22+（当前验证使用 v26.15.0）
- 一个兼容主题配置的 **Hugo Extended** 可执行文件
  - 可通过 `HUGO_BIN` 指定；未设置时使用 `PATH` 上的 `hugo`
  - 当前验证使用 `hugo v0.157.0+extended windows/amd64`
  - 本机预装的 Hugo 0.173 已移除 `languageCode` / `.Site.LanguageCode`，且缺少 Dart Sass，无法直接构建未修改的主题；这属于单独的 Hugo/CI 工具升级，不在本次依赖现代化范围内。实验时从 Go 模块代理本地编译了 0.157.0：`go install -tags extended github.com/gohugoio/hugo@v0.157.0`
- Chrome / Chromium（浏览器测试通过 `playwright-core` 驱动）
  - 默认自动探测系统 Chrome/Edge，也可以设置 `CHROME_BIN`
- 网络访问：CDN 用例需要 jsDelivr；生成二维码图片解码需要 `jsqr`。`npm install` 安装 `playwright-core` 与 `jsqr`。本地包/本地字体用例首次会把 npm 包解包到 `tests/.cache/`（已忽略），若无法下载则跳过该条用例。

## 运行

```powershell
# 仓库根目录
$env:HUGO_BIN = "C:\path\to\hugo.exe"   # Hugo Extended
$env:CHROME_BIN = "C:\Program Files\Google\Chrome\Application\chrome.exe" # 可选

cd tests
npm install
npm run test:build     # Hugo 构建/URL/开关/清单用例
npm run test:browser   # Playwright + 本地静态服务器用例
npm test               # 全部
```

每次测试会在系统临时目录创建独立站点，以 junction/symlink 引用当前主题，不会写出到仓库；浏览器用例用临时端口启动静态服务器。

## 覆盖范围

- **第一阶段兼容性**（`phase1.test.mjs`）
  - 三份新版示例配置可构建，且没有启用重复的默认 `[params.lib.path]` 路径 / 默认 `lunr_lang` 德语文件
  - `tests/fixtures/legacy-en-config.toml` 是改动前英文示例配置的完整快照；旧路径继续覆盖主题默认值
  - 默认 jsDelivr 地址、自定义 CDN、单项覆盖、`host = "/"` 本地路径、Giscus/Utterances/不蒜子完整服务地址
  - 修改清单中一个包的版本会同步改变该包全部资源，同时保留用户单项覆盖
  - `meme` 命名空间与站点 `data/dependencies.toml` 的其他根键共存
  - 未知资源类型、缺失 `version`、缺失 `lang` 占位符参数时构建失败，错误包含请求的资源类型和缺失字段
- **KaTeX**（`katex.test.mjs`、`browser.test.mjs`）
  - 四个资源统一为 `0.19.1`；CDN 顺序 core → mhchem → auto-render
  - 行内、独立公式、化学式、缺失字形（strict `symbolNotInFont` 警告）与无效输入；单个公式错误后其他公式继续渲染
  - CDN 字体请求全部 200；本地 `host = "/"` 时字体相对 CSS 路径加载且无 404
  - 旧配置显式 0.13.0 路径仍可用
- **instant.page**（`instant-page.test.mjs`、`browser.test.mjs`）
  - 版本 `5.2.0`、入口 `instantpage.js`、单一 `type="module"` 脚本
  - 悬停站内链接与 `touchstart` 触发预取；带查询参数链接、外链不预取
  - 关闭时脚本不加载也不预取
- **qrcode-generator**（`qrcode.test.mjs`、`browser.test.mjs`）
  - 版本 `2.0.4`、入口 `dist/qrcode.js`、浏览器全局 `qrcode`
  - 用 `jsQR` 解码普通 URL、中文百分号编码路径、长路径，结果与 canonical/perma URL 完全一致
  - 查询参数、百分号编码和原始中文输入按 UTF-8 编码，无截断或重复编码
  - 旧配置显式 1.4.4 路径仍可使用；关闭分享时不加载二维码脚本
- **lunr-languages**（`lunr.test.mjs`、`browser.test.mjs`）
  - `lunr-languages@1.24.0`，保留 `lunr@2.3.9`；核实所有现有支持语言的 `min/lunr.<lang>.min.js` 释放文件存在
  - 语言代码统一取 `.Site.Language.Lang` 的小写基础语言码，并同时用于 HTML 资源选择与 JS 初始化
  - 英语、德语（含 `de-de` 地区码）、日语、`pt-br`、不支持语言与中文回退
  - 日语加载顺序：lunr → tinyseg → stemmer support → lunr.ja → 搜索脚本
  - 德语词干匹配（`Haus` 命中 `Häuser`）；不支持语言/中文只加载 Lunr 核心，无 404 并显示构建警告
  - 索引文本与查询输入统一 NFC（NFD 索引 + NFC 查询、NFC 索引 + NFD 查询均通过）
  - 旧配置显式 `lunr_lang` 德语路径在德语站点继续生效
- **组合验证**（`matrix.test.mjs`、`browser.test.mjs`）
  - 四项升级同时启用：Hugo 构建、德语搜索、KaTeX 渲染、二维码解码、instant.page 预取、无控制台异常/同源 404
  - 相关功能全部关闭：输出不含第三方依赖 URL，浏览器没有第三方库请求

## 本地验证记录（2026-12-24）

- Hugo：`v0.157.0+extended windows/amd64`（本地 Go 构建，测试站点由 Hugo Extended 构建；未改动 CI）
- 浏览器：Google Chrome `159.0.8154.113`（headless，通过 `playwright-core@1.66.1`）
- 结果：`npm test` 全部通过（构建类 28 条 + 浏览器类 12 条）
- 代表页面：`/posts/lab-post/`、`/posts/katex/`、`/posts/instant-page/`、`/posts/qr-normal/`、`/posts/中文-路径/`（canonical 为百分号编码）、长路径二维码页、`/posts/combined/`，以及首页搜索（en / de-de / ja / eo / zh-cn）
- 旧配置兼容：`tests/fixtures/legacy-en-config.toml` 构建并对比资源路径、加载顺序和开关；四包升级后仍可覆盖为各自旧版本
