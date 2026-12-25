简体中文 |
[繁體中文](https://github.com/reuixiy/hugo-theme-meme/blob/master/README.zh-tw.md) |
[English](https://github.com/reuixiy/hugo-theme-meme/blob/master/README.md)

<div align="center"><img src="https://raw.githubusercontent.com/reuixiy/hugo-theme-meme/master/static/icons/apple-touch-icon.png" /></div>

# <div align="center">MemE</div>

## 简介

MemE 是一个强大且可高度定制的 [GoHugo](https://github.com/gohugoio/hugo) 博客主题，专为个人博客设计，专注于优雅、简约、现代，以及代码之最佳实践。

## 预览

[![tn.png](https://raw.githubusercontent.com/reuixiy/hugo-theme-meme/master/images/tn.png)](https://io-oi.me/hugo-theme-meme/)

### 文档

[Hugo 主题 MemE 文档](https://io-oi.me/tech/documentation-of-hugo-theme-meme/)

### 浏览器支持

MemE 广泛地使用了 [CSS 变量](https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties)和 [let 声明](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let)。这些特性被以下浏览器所支持：

- Chrome 49+
- Firefox 44+
- Edge 15+
- Opera 36+
- Safari 10+

IE（Internet Explorer）浏览器不支持 CSS 变量。

## 快速开始

https://gohugo.io/getting-started/quick-start/

### 安装 Hugo（`extended` 扩展版）

对于 Arch Linux 的用户：

```sh
~ $ sudo pacman -S hugo
~ $ hugo new site blog
```

对于其它系统的用户，请查看：https://gohugo.io/getting-started/installing/

### 安装 MemE

```sh
~ $ cd blog
~/blog $ git init
~/blog $ git submodule add --depth 1 https://github.com/reuixiy/hugo-theme-meme.git themes/meme
```

### 开始写作

1. 将 `hugo.toml` 替换为[示例配置](https://github.com/reuixiy/hugo-theme-meme/blob/master/config-examples/zh-cn/config.toml)。

   ```sh
   ~/blog $ rm hugo.toml && cp themes/meme/config-examples/zh-cn/config.toml config.toml
   ```

2. 新建一篇文章和一个关于页面：

   ```sh
   ~/blog $ hugo new "posts/hello-world.md"
   ~/blog $ hugo new "about/_index.md"
   ```

3. 现在：

   ```sh
   ~/blog $ hugo server -D
   ```

## 定制 MemE

MemE 通过 Hugo 管道实现使用 SCSS 生成 CSS，而非静态的 CSS 文件，同时提供一个 [`_custom.scss`](https://github.com/reuixiy/hugo-theme-meme/blob/master/assets/scss/custom/_custom.scss) 文件以供用户定制。

直接新建一个 `~/blog/assets/scss/custom/_custom.scss` 并将你自己的样式加入其中，就能覆盖主题的 `~/blog/themes/meme/assets/scss/custom/_custom.scss` 文件，且其会正确地被应用。

主题 SCSS 已迁移到 Dart Sass 模块（`@use`），不再使用 `@import`。你的 `_custom.scss` 会被追加在主题 CSS 之后，因此现有的纯 CSS 以及使用 `$fontSize`、`$duration`、`$postWidth`、`alpha()`、`blur` 或 `tabSize` 等历史变量和混入的写法仍然有效。由于 `_custom.scss` 不是独立模块加载的，请不要在文件中写入 `@use`、`@forward` 或 `@import` 指令。契约、迁移示例与已知限制见 [assets/scss/main.md](assets/scss/main.md) 和 [assets/scss/custom/_custom.md](assets/scss/custom/_custom.md)。站点样式参数会在主题规则之前输出为 `:root` CSS 自定义属性（例如 `--font-size`、`--duration`、`--post-width` 和主题颜色分量），因此 `_custom.scss` 也可以直接用普通 CSS 覆盖它们；功能开关和响应式断点仍属于 `assets/scss/main.md` 记录的编译期分支。

事实上，在 Hugo 中你可以覆盖主题的任何模板，见这个非官方的镜像网页：<https://gohugobrasil.netlify.com/themes/customizing/>

## 更新 MemE

```sh
~/blog $ git submodule update --rebase --remote
# 或
~/blog $ cd themes/meme && git pull
```

如果失败了，请尝试：

1. 删除 `meme` 文件夹，比如

   ```sh
   ~/blog $ rm -rf themes/meme
   ```

2. 重新克隆 MemE

   ```sh
   ~/blog $ git clone --depth 1 https://github.com/reuixiy/hugo-theme-meme.git themes/meme
   ```

**特别注意**：MemE 主题有时会新增一些全新功能或一些毁灭改动，所以在你更新完后，请务必检查 [`config.toml` 的改动历史](https://github.com/reuixiy/hugo-theme-meme/commits/master/config-examples)并将相应内容也更新！

**第三方库的升级说明**：MemE 现在把默认版本和路径声明在主题自带的 `data/dependencies.toml` 中，只有需要主动覆盖时才要填写 `[params.lib.path]`。如果你的 `config.toml` 是从旧示例复制的，其中可能仍包含与旧默认值重复的路径（包括默认启用的 `lunr_lang` 德语文件）。这些路径会继续覆盖主题默认值，因此现有站点不受影响。如果希望跟随主题更新，请删除从旧示例复制的默认路径，只保留有意自定义的项。MemE 不会自动改写站点配置。

**主题脚本 TypeScript 迁移说明**：原先位于 `assets/js/` 的内部脚本现已是 `assets/ts/` 中经过严格类型检查的 TypeScript 模块，由 Hugo 编译并打包；站点构建仍只发布静态 JavaScript，不需要 Node.js、npm、pnpm 或 `node_modules`。`assets/js/custom.js` 仍是参与模板渲染的用户扩展文件，并继续合并到主题模块之后。如果你的站点曾直接覆盖旧的 `assets/js/*.js` 内部脚本，该覆盖现已不再加载；请改为覆盖对应的 `assets/ts/*.ts` 模块，或把站点专用代码移到 `assets/js/custom.js` / `layouts/partials/custom/script.html`。兼容全局 `throttle`、`delayTime`、`getCurrentTheme`、`changeMode` 和 `window.meme` 仍然保留，入口对照见[迁移交接记录](docs/typescript-migration-handoff.md)。MemE 现要求 Hugo `0.173.0` 或更高版本，并在 `PATH` 中提供 Dart Sass `2.3.0`（也可用 `DART_SASS_BINARY` 指定）；如果尚未安装，请安装独立的 Sass 编译器（例如 `npm install --global sass@2.3.0`，或使用对应平台的 Dart Sass 二进制）。示例配置已用 `locale` 代替被移除的 `languageCode`。维护者检查在仓库根目录使用 pnpm，不影响站点构建。

## Awesome MemE

请看 [#2](https://github.com/reuixiy/hugo-theme-meme/issues/2)。

## 支持的 Front Matter

请看 <https://github.com/reuixiy/hugo-theme-meme#supported-front-matter>。

## 赞助

请看 <https://github.com/reuixiy/hugo-theme-meme#sponsorship>。
