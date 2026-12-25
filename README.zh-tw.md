繁體中文 |
[简体中文](https://github.com/reuixiy/hugo-theme-meme/blob/master/README.zh-cn.md) |
[English](https://github.com/reuixiy/hugo-theme-meme/blob/master/README.md)

<div align="center"><img src="https://raw.githubusercontent.com/reuixiy/hugo-theme-meme/master/static/icons/apple-touch-icon.png" /></div>

# <div align="center">MemE</div>

## 簡介

MemE 是一個強大且可高度客制化的 [GoHugo](https://github.com/gohugoio/hugo) 部落格主題，專為個人部落格設計，專注於優雅、簡約、現代，以及程式碼之最佳實踐。

## 預覽

[![tn.png](https://raw.githubusercontent.com/reuixiy/hugo-theme-meme/master/images/tn.png)](https://io-oi.me/hugo-theme-meme/)

### 文檔

[Hugo 主題 MemE 文檔](https://io-oi.me/tech/documentation-of-hugo-theme-meme/)

### 瀏覽器支援

MemE 廣泛地使用了 [CSS 變數](https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties)和 [let 宣告](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let)。這些特性被以下瀏覽器所支援：

- Chrome 49+
- Firefox 44+
- Edge 15+
- Opera 36+
- Safari 10+

IE（Internet Explorer）瀏覽器不支援 CSS 變數。

## 快速開始

https://gohugo.io/getting-started/quick-start/

### 安裝 Hugo（`extended` 擴充套件版）

對於 Arch Linux 的使用者：

```sh
~ $ sudo pacman -S hugo
~ $ hugo new site blog
```

對於其它作業系統的使用者，請檢視：https://gohugo.io/getting-started/installing/

### 安裝 MemE

```sh
~ $ cd blog
~/blog $ git init
~/blog $ git submodule add --depth 1 https://github.com/reuixiy/hugo-theme-meme.git themes/meme
```

### 開始寫作

1. 將 `hugo.toml` 替換為[示例配置](https://github.com/reuixiy/hugo-theme-meme/blob/master/config-examples/zh-tw/config.toml)。

   ```sh
   ~/blog $ rm hugo.toml && cp themes/meme/config-examples/zh-tw/config.toml config.toml
   ```

2. 新建一篇文章和一個關於頁面：

   ```sh
   ~/blog $ hugo new "posts/hello-world.md"
   ~/blog $ hugo new "about/_index.md"
   ```

3. 現在：

   ```sh
   ~/blog $ hugo server -D
   ```

## 定製 MemE

MemE 透過 Hugo 管道實現使用 SCSS 生成 CSS，而非靜態的 CSS 檔案，同時提供一個 [`_custom.scss`](https://github.com/reuixiy/hugo-theme-meme/blob/master/assets/scss/custom/_custom.scss) 檔案以供使用者定製。

直接新建一個 `~/blog/assets/scss/custom/_custom.scss` 並將你自己的樣式加入其中，就能覆蓋主題的 `~/blog/themes/meme/assets/scss/custom/_custom.scss` 檔案，且其會正確地被應用。

主題 SCSS 已遷移到 Dart Sass 模組（`@use`），不再使用 `@import`。你的 `_custom.scss` 會被附加在主題 CSS 之後，因此現有的純 CSS 以及使用 `$fontSize`、`$duration`、`$postWidth`、`alpha()`、`blur` 或 `tabSize` 等歷史變數和混入的寫法仍然有效。由於 `_custom.scss` 不是獨立模組載入的，請不要在檔案中寫入 `@use`、`@forward` 或 `@import` 指令。契約、遷移範例與已知限制見 [assets/scss/main.md](assets/scss/main.md) 和 [assets/scss/custom/_custom.md](assets/scss/custom/_custom.md)。站點樣式參數會在主題規則之前輸出為 `:root` CSS 自訂屬性（例如 `--font-size`、`--duration`、`--post-width` 與主題顏色分量），因此 `_custom.scss` 也可以直接用一般 CSS 覆寫它們；功能開關與響應式斷點仍屬於 `assets/scss/main.md` 記錄的編譯期分支。

事實上，在 Hugo 中你可以覆蓋主題的任何模板，見這個非官方的映象網頁：<https://gohugobrasil.netlify.com/themes/customizing/>

## 更新 MemE

```sh
~/blog $ git submodule update --rebase --remote
# 或
~/blog $ cd themes/meme && git pull
```

如果失敗了，請嘗試：

1. 刪除 `meme` 資料夾，比如

   ```sh
   ~/blog $ rm -rf themes/meme
   ```

2. 重新克隆 MemE

   ```sh
   ~/blog $ git clone --depth 1 https://github.com/reuixiy/hugo-theme-meme.git themes/meme
   ```

**特別注意**：MemE 主題有時會新增一些全新功能或一些毀滅改動，所以在你更新完後，請務必檢查 [`config.toml` 的改動歷史](https://github.com/reuixiy/hugo-theme-meme/commits/master/config-examples)並將相應內容也更新！

**第三方庫的升級說明**：MemE 現在把預設版本和路徑聲明在主題自帶的 `data/dependencies.toml` 中，只有需要主動覆蓋時才要填寫 `[params.lib.path]`。如果你的 `config.toml` 是從舊示例複製的，其中可能仍包含與舊預設值重複的路徑（包括預設啟用的 `lunr_lang` 德語檔案）。這些路徑會繼續覆蓋主題預設值，因此現有站點不受影響。如果希望跟隨主題更新，請刪除從舊示例複製的預設路徑，只保留有意自訂的項。MemE 不會自動改寫站點設定。

**主題腳本 TypeScript 遷移說明**：原先位於 `assets/js/` 的內部腳本現已是 `assets/ts/` 中經過嚴格類型檢查的 TypeScript 模組，由 Hugo 編譯並打包；站點建置仍只發佈靜態 JavaScript，不需要 Node.js、npm、pnpm 或 `node_modules`。`assets/js/custom.js` 仍是參與模板渲染的使用者擴充檔案，並繼續合併到主題模組之後。如果你的站點曾直接覆蓋舊的 `assets/js/*.js` 內部腳本，該覆蓋現已不再載入；請改為覆蓋對應的 `assets/ts/*.ts` 模組，或把站點專用程式移到 `assets/js/custom.js` / `layouts/partials/custom/script.html`。相容全域 `throttle`、`delayTime`、`getCurrentTheme`、`changeMode` 和 `window.meme` 仍然保留，入口對照見[遷移交接記錄](docs/typescript-migration-handoff.md)。MemE 現要求 Hugo `0.173.0` 或更高版本，並在 `PATH` 中提供 Dart Sass `2.3.0`（也可用 `DART_SASS_BINARY` 指定）；如果尚未安裝，請安裝獨立的 Sass 編譯器（例如 `npm install --global sass@2.3.0`，或使用對應平台的 Dart Sass 二進位）。示例設定已用 `locale` 代替被移除的 `languageCode`。維護者檢查在倉庫根目錄使用 pnpm，不影響站點建置。

## Awesome MemE

請看 [#2](https://github.com/reuixiy/hugo-theme-meme/issues/2)。

## 支援的 Front Matter

請看 <https://github.com/reuixiy/hugo-theme-meme#supported-front-matter>。

## 讚助

請看 <https://github.com/reuixiy/hugo-theme-meme#sponsorship>。
