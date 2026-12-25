import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildSite, createSite, readExampleConfig, repoRoot } from "./lib/site.mjs";
import { migrationCases, multilingualOverride } from "./lib/migration-sites.mjs";

function normalize(value) {
  return value.replaceAll("\\", "/");
}

function cssEntries(site) {
  return site
    .files()
    .map(normalize)
    .filter((file) => file.endsWith(".css"))
    .sort()
    .map((file) => {
      const absolute = path.join(site.publicDir, file);
      return {
        path: file,
        text: site.read(file),
        bytes: fs.readFileSync(absolute),
      };
    });
}

function soleCss(site) {
  const entries = cssEntries(site);
  assert.equal(entries.length, 1, "expected one generated stylesheet");
  return entries[0];
}

function assertNoDeprecations(stderr) {
  assert.ok(
    !/Dart Sass:/.test(stderr) && !/\b(?:DEPRECATED|DEPRECATION WARNING)\b/.test(stderr),
    `unexpected Dart Sass warning:\n${stderr}`,
  );
}

function migrationCase(name) {
  const found = migrationCases().find((entry) => entry.name === name);
  assert.ok(found, `missing migration sample: ${name}`);
  return found;
}

function parseAttributes(raw) {
  const attributes = {};
  for (const match of raw.matchAll(/([\w:-]+)(?:\s*=\s*"([^"]*)")?/g)) {
    attributes[match[1]] = match[2] ?? "";
  }
  return attributes;
}

function stylesheetLink(site, htmlPath) {
  const html = site.read(htmlPath);
  const links = [...html.matchAll(/<link\b([^>]*)>/gi)]
    .map((match) => parseAttributes(match[1]))
    .filter((tag) => tag.rel === "stylesheet" && tag.href?.includes("/css/meme.min"));
  assert.equal(links.length, 1, "expected one theme stylesheet link");
  return links[0];
}

test("style parameters compile to CSS custom properties and keep computed formulas", () => {
  const defaults = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
fontSize = 16
lineHeight = 2
duration = 0.5
postWidth = 42
listWidth = 42
`,
    ],
  });
  try {
    assertNoDeprecations(defaults.stderr);
    const css = soleCss(defaults).text;
    assert.match(css, /^:root\{--font-size:16px;--tab-size:4;--line-height:2;/);
    assert.match(css, /--post-width:42em/);
    assert.match(css, /--list-width:42em/);
    assert.match(css, /--duration:0\.5s/);
    assert.match(css, /--max-width:752px/);
    assert.match(css, /--header-height:57\.888px/);
    assert.match(
      css,
      /\.drop-cap\{float:left;font-size:calc\(var\(--font-size\)\*3\);margin-right:calc\(var\(--line-height\)\*var\(--font-size\) - var\(--font-size\)\);margin-top:calc\(var\(--font-size\)\/var\(--line-height\)\);line-height:calc\(var\(--line-height\)\*var\(--font-size\)\)\}/,
    );
    assert.match(
      css,
      /\.list-item ::before\{[^}]*width:calc\(var\(--font-size\)\/3\);height:calc\(var\(--font-size\)\/3\)/,
    );
    assert.match(
      css,
      /\.anchor-link\{opacity:var\(--anchor-opacity\);transition:all calc\(var\(--duration\)\/2\)\}/,
    );
    assert.match(css, /\.post-body\{margin-top:1\.6842em !important;font-weight:400\}/);
    assert.match(css, /\.post-body a\{color:var\(--color-primary\);text-decoration:none\}/);
    assert.match(
      css,
      /blockquote\{margin:1\.0526em 0;padding-left:1\.0526em;color:var\(--color-contrast-high\);font-weight:400;border-left:4px solid var\(--color-primary\)\}/,
    );
    assert.match(
      css,
      /h1\{font-size:2\.1053em\}h2\{font-size:1\.625em\}h3\{font-size:1\.375em\}h4\{font-size:1\.125em\}/,
    );
    assert.match(css, /body\{[^}]*line-height:1\.6;font-weight:400/);
    assert.match(css, /\.post-title\{margin:\.378em 0 0;line-height:1\.1;text-align:start\}/);
    assert.match(
      css,
      /(?:^|})code\{padding:calc\(var\(--font-size\)\/8\) calc\(var\(--font-size\)\/4\);/,
    );
    assert.match(css, /@media\(max-width: 752px\)/);
    assert.doesNotMatch(css, /\.drop-cap\{float:left;font-size:48px/);
  } finally {
    defaults.cleanup();
  }

  const custom = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
fontSize = 20
lineHeight = 2.5
duration = 0.8
postWidth = 50
listWidth = 44
`,
    ],
  });
  try {
    assertNoDeprecations(custom.stderr);
    const css = soleCss(custom).text;
    assert.match(css, /^:root\{--font-size:20px;--tab-size:4;--line-height:2\.5;/);
    assert.match(css, /--post-width:50em/);
    assert.match(css, /--list-width:44em/);
    assert.match(css, /--duration:0\.8s/);
    assert.match(css, /--max-width:1100px/);
    assert.match(css, /--header-height:72\.36px/);
    assert.match(css, /@media\(max-width: 1100px\)/);
    assert.match(css, /\.drop-cap\{float:left;font-size:calc\(var\(--font-size\)\*3\);/);
    assert.doesNotMatch(css, /\.drop-cap\{float:left;font-size:60px/);
  } finally {
    custom.cleanup();
  }
});

test("paper palette and reference typography defaults are emitted", () => {
  const site = buildSite({ config: readExampleConfig("zh-cn") });
  try {
    assertNoDeprecations(site.stderr);
    const css = soleCss(site).text;
    assert.match(
      css,
      /^:root\{--font-size:19px;--tab-size:4;--line-height:1\.6;--post-width:38\.3158em;--list-width:38\.3158em;--duration:0\.5s;--max-height:20em;--max-width:823\.0002px;/,
    );
    assert.match(
      css,
      /--primary-color-light-h:5;--primary-color-light-s:46%;--primary-color-light-l:48%/,
    );
    assert.match(
      css,
      /--font-family-body:(?:'glyph-correction', )?'Noto Sans SC', 'Noto Sans', sans-serif/,
    );
    assert.match(
      css,
      /--font-family-title:(?:'glyph-correction', )?'Roboto Slab', 'Noto Sans SC', sans-serif/,
    );
    assert.ok(css.includes("--color-bg:hsl(30, 22.22%, 96.47%)"));
    assert.ok(css.includes("--color-contrast-lower:hsl(30, 8.33%, 90.59%)"));
    assert.ok(css.includes("--color-contrast-low:hsl(40, 3.53%, 83.33%)"));
    assert.ok(css.includes("--color-detail:hsl(20, 4.48%, 86.86%)"));
    assert.ok(css.includes("--color-contrast-medium:hsl(0, 0.4%, 51.57%)"));
    assert.ok(css.includes("--color-contrast-high:hsl(180, 0.92%, 21.37%)"));
    assert.ok(css.includes("--color-bg:hsl(30, 7.14%, 10.98%)"));
    assert.ok(
      css.includes(
        "h1{font-size:2.1053em}h2{font-size:1.625em}h3{font-size:1.375em}h4{font-size:1.125em}h5{font-size:1em}h6{font-size:.875em}",
      ),
    );
    assert.ok(
      css.includes(
        ".post-subtitle{margin:.2105em 0 0;font-size:1em;line-height:1.4737;font-weight:400;color:var(--color-contrast-medium);text-align:start}",
      ),
    );
    assert.ok(css.includes(".post p{margin:0 0 1.0526em;line-height:var(--line-height)}"));
    assert.ok(
      css.includes(
        ".caption{display:block;width:70%;margin:-1.5789em auto 0;padding-left:15%;padding-right:15%;text-align:center;font-size:.7368em;line-height:1.4286;color:var(--color-contrast-medium)}",
      ),
    );
    assert.ok(
      css.includes(
        ".post-meta{color:var(--color-contrast-medium);font-size:.7368em;line-height:1.4286;text-align:center;margin:1rem 0}",
      ),
    );
    assert.ok(css.includes("html,body{font-size:calc(var(--font-size)*.894736842)}"));
  } finally {
    site.cleanup();
  }
});

test("style parameter changes only rewrite the CSS custom property block", () => {
  const baseConfig = readExampleConfig("en");
  const baseOverrides = [`timeZone = "UTC"\n[params]\nmainSections = ["posts"]\n`];
  const base = buildSite({
    config: baseConfig,
    overrides: [
      ...baseOverrides,
      `[params]
duration = 0.5
lineHeight = 1.618
tabSize = 4
primaryColorLight = "220, 90%, 56%"
primaryColorDark = "201, 65%, 62%"
fontFamilyBody = "'IBM Plex Serif', serif"
iconColor = "#f06292"
headerBackground = "linear-gradient(90deg, #f795331a 0, #f370551a 15%, #ef4e7b1a 30%, #a166ab1a 44%, #5073b81a 58%, #1098ad1a 72%, #07b39b1a 86%, #6dba821a 100%)"
`,
    ],
  });
  const variant = buildSite({
    config: baseConfig,
    overrides: [
      ...baseOverrides,
      `[params]
duration = 0.8
lineHeight = 2.2
tabSize = 2
primaryColorLight = "123, 45%, 67%"
primaryColorDark = "210, 50%, 40%"
fontFamilyBody = "'Noto Serif', serif"
iconColor = "#123456"
headerBackground = "linear-gradient(90deg, #111 0, #222 100%)"
`,
    ],
  });
  try {
    assertNoDeprecations(base.stderr);
    assertNoDeprecations(variant.stderr);
    const split = (css) => {
      const end = css.indexOf("}") + 1;
      assert.ok(css.startsWith(":root{") && end > 1);
      return [css.slice(0, end), css.slice(end)];
    };
    const [baseVars, baseTheme] = split(soleCss(base).text);
    const [variantVars, variantTheme] = split(soleCss(variant).text);
    assert.notEqual(baseVars, variantVars);
    assert.match(baseVars, /--duration:0\.5s/);
    assert.match(variantVars, /--duration:0\.8s/);
    assert.match(variantVars, /--line-height:2\.2/);
    assert.match(variantVars, /--tab-size:2/);
    assert.match(variantVars, /--primary-color-light-h:123/);
    assert.match(variantVars, /--font-family-body:'Noto Serif', serif/);
    assert.match(variantVars, /--icon-color:#123456/);
    assert.equal(
      variantTheme,
      baseTheme,
      "theme CSS should stay byte-identical when only runtime style values change",
    );
  } finally {
    base.cleanup();
    variant.cleanup();
  }
});

test("deprecation guard rejects Hugo and raw Dart Sass warning formats", () => {
  for (const warning of [
    "WARN  Dart Sass: DEPRECATED [import]: Sass @import rules are deprecated",
    "WARN  Dart Sass: DEPRECATION WARNING [global-builtin]: Global built-in functions are deprecated",
    "DEPRECATED [if-function]: The Sass if() function.",
  ]) {
    assert.throws(() => assertNoDeprecations(warning));
  }
  assert.doesNotThrow(() => assertNoDeprecations(""));
});

test("SCSS feature flags conditionally emit themes, navigation, search, and responsive rules", () => {
  const allOff = buildSite(migrationCase("all-off"));
  try {
    assertNoDeprecations(allOff.stderr);
    const css = soleCss(allOff).text;
    for (const selector of [
      "#theme-switcher",
      "#lang-switcher",
      "#nav-toggle{",
      ".back-to-top",
      ".post-share",
      ".load-comments",
      ".search{",
      "prefers-color-scheme: dark",
      "grid-column:1/-1",
    ]) {
      assert.ok(!css.includes(selector), `all-off CSS still contains ${selector}`);
    }
    assert.ok(css.includes("@media(prefers-color-scheme: light)"));
  } finally {
    allOff.cleanup();
  }

  const enabled = buildSite(migrationCase("default"));
  try {
    assertNoDeprecations(enabled.stderr);
    const css = soleCss(enabled).text;
    assert.ok(css.includes("@media(prefers-color-scheme: dark)"));
    assert.ok(css.includes(":root[data-theme=dark]"));
    assert.ok(css.includes("#theme-switcher"));
    assert.ok(css.includes("#nav-toggle{"));
    assert.ok(css.includes(".search{"));
    assert.ok(css.includes(".back-to-top"));
    assert.ok(css.includes("grid-column:1/-1"));
  } finally {
    enabled.cleanup();
  }

  const darkDefault = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
defaultTheme = "dark"
primaryColorLight = "123, 45%, 67%"
primaryColorDark = "210, 50%, 40%"
`,
    ],
  });
  try {
    assertNoDeprecations(darkDefault.stderr);
    const css = soleCss(darkDefault).text;
    assert.match(
      css,
      /:root\{--font-size:19px;[^}]*--primary-color-light-h:123;[^}]*--primary-color-dark-h:210;[^}]*--primary-color-dark-s:50%;--primary-color-dark-l:40%/,
    );
    assert.match(
      css,
      /:root\{--theme-name: "dark";--color-primary:hsl\(var\(--primary-color-dark-h\), var\(--primary-color-dark-s\), var\(--primary-color-dark-l\)\)/,
    );
    assert.match(css, /:root\[data-theme=light\]\{--theme-name: "light"/);
    assert.match(css, /@media\(prefers-color-scheme: light\)/);
    assert.ok(css.includes("--color-primary-h:var(--primary-color-dark-h)"));
    assert.ok(css.includes("--color-primary-h:var(--primary-color-light-h)"));
  } finally {
    darkDefault.cleanup();
  }
});

const customScss = `.custom-pure { border: 1px solid #123456; }
.custom-vars {
  font-size: $fontSize;
  line-height: $lineHeight;
  width: $postWidth;
  padding-left: $listWidth;
  transition-duration: $duration;
  max-width: $maxWidth;
  color: alpha(var(--color-primary), 0.5);
  @include blur;
  @include tabSize;
}
`;

test("site custom SCSS override keeps CSS, legacy variables, and theme mixins", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
fontSize = 17
lineHeight = 1.9
postWidth = 40
listWidth = 38
duration = 0.7
`,
    ],
    extraFiles: { "assets/scss/custom/_custom.scss": customScss },
  });
  try {
    assertNoDeprecations(site.stderr);
    const css = soleCss(site).text;
    assert.ok(
      css.endsWith(
        `.custom-pure{border:1px solid #123456}.custom-vars{font-size:17px;line-height:1.9;width:40em;padding-left:38em;transition-duration:.7s;max-width:765px;color:hsla(var(--color-primary-h), var(--color-primary-s), var(--color-primary-l), 0.5);-webkit-backdrop-filter:saturate(180%) blur(1em);backdrop-filter:saturate(180%) blur(1em);-moz-tab-size:4;tab-size:4}`,
      ),
      "custom override should be appended after theme CSS",
    );
  } finally {
    site.cleanup();
  }
});

test("compatibility bridge exposes historical functions and mixins to site overrides", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    extraFiles: {
      "assets/scss/custom/_custom.scss": `.bridge-functions {
  content: str-replace("a-b-c", "-", "_");
  z-index: strip-unit(12px);
}
.bridge-colors {
  @include defineColorHSL(--custom-color, 10, 20%, 30%);
  color: var(--custom-color);
}
.bridge-light { @include light-theme; }
.bridge-dark { @include dark-theme; }
`,
    },
  });
  try {
    assertNoDeprecations(site.stderr);
    const css = soleCss(site).text;
    assert.ok(
      css.includes('.bridge-functions{content:"a_b_c";z-index:12}'),
      "str-replace and strip-unit should remain available",
    );
    assert.ok(
      css.includes(
        ".bridge-colors{--custom-color:hsl(10, 20%, 30%);--custom-color-h:10;--custom-color-s:20%;--custom-color-l:30%;color:var(--custom-color)}",
      ),
      "defineColorHSL should remain available",
    );
    assert.ok(
      css.includes('.bridge-light{--theme-name: "light";--color-primary:hsl(5, 46%, 48%);'),
      "light-theme should remain available",
    );
    assert.ok(
      css.includes('.bridge-dark{--theme-name: "dark";--color-primary:hsl(6, 51%, 63%);'),
      "dark-theme should remain available",
    );
  } finally {
    site.cleanup();
  }
});

test("editing the site custom SCSS override rebuilds only through the normal fingerprint flow", () => {
  const site = createSite({
    config: readExampleConfig("en"),
    extraFiles: {
      "assets/scss/custom/_custom.scss": ".custom-a { color: red; }\n",
    },
  });
  try {
    assert.equal(site.status, 0, `${site.stdout}\n${site.stderr}`);
    assertNoDeprecations(site.stderr);
    const before = soleCss(site);
    assert.ok(before.text.includes(".custom-a{color:red}"));
    assert.ok(!before.text.includes(".custom-b"));

    site.writeSource("assets/scss/custom/_custom.scss", ".custom-b { color: blue; }\n");
    site.rebuild();
    assert.equal(site.status, 0, `${site.stdout}\n${site.stderr}`);
    assertNoDeprecations(site.stderr);
    const after = soleCss(site);
    assert.notEqual(after.path, before.path);
    assert.ok(after.text.includes(".custom-b{color:blue}"));
    assert.ok(!after.text.includes(".custom-a"));
  } finally {
    site.cleanup();
  }
});

test("multilingual subpath custom overrides stay isolated and keep fingerprint and SRI valid", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      multilingualOverride,
      `[params]
enableFingerprint = true
enableSRI = true
enableChinesePunctuationGlyphCorrection = true
`,
    ],
    extraFiles: {
      "assets/scss/custom/_custom.scss": ".multi-custom { color: #abcdef; }\n",
    },
    baseURL: "http://127.0.0.1:1314/docs/",
  });
  try {
    assertNoDeprecations(site.stderr);
    const entries = cssEntries(site);
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((entry) => entry.path.split("/")[0]),
      ["de", "en"],
    );
    for (const entry of entries) {
      assert.match(entry.path, /^(?:de|en)\/css\/meme\.min\.[0-9a-f]{64}\.css$/);
      assert.ok(entry.text.endsWith(".multi-custom{color:#abcdef}"));
      assert.ok(entry.text.includes('url("/docs/fonts/glyph-correction.woff2")'));
      const language = entry.path.slice(0, 2);
      const htmlPath = language === "en" ? "en/posts/lab-post/index.html" : "de/index.html";
      const link = stylesheetLink(site, htmlPath);
      assert.equal(link.href, `/docs/${entry.path}`);
      const integrity = link.integrity.replaceAll("&#43;", "+").replaceAll("&amp;", "&");
      const separator = integrity.indexOf("-");
      const algorithm = integrity.slice(0, separator);
      const digest = integrity.slice(separator + 1);
      const expected = crypto.createHash(algorithm).update(entry.bytes).digest("base64");
      assert.equal(digest, expected);
    }
  } finally {
    site.cleanup();
  }
});

test("site custom SCSS can override CSS custom properties after the variable block", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    extraFiles: {
      "assets/scss/custom/_custom.scss": ":root { --font-size: 20px; --duration: 1s; }\n",
    },
  });
  try {
    assertNoDeprecations(site.stderr);
    const css = soleCss(site).text;
    assert.match(css, /^:root\{--font-size:19px;/);
    assert.match(css, /:root\{--font-size:\s*20px;--duration:\s*1s\}\s*$/);
  } finally {
    site.cleanup();
  }
});

test("SVG brand style variables and header height are emitted for the SVG branch", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
siteBrandSVG = true
fontSize = 20
`,
    ],
  });
  try {
    assertNoDeprecations(site.stderr);
    const css = soleCss(site).text;
    assert.match(css, /--site-brand-svg-width:250px/);
    assert.match(css, /--site-brand-svg-height:100px/);
    assert.match(css, /--site-brand-svg-fill:#fff/);
    assert.match(css, /--header-height:140px/);
    assert.match(
      css,
      /\.brand\{width:var\(--site-brand-svg-width\);height:var\(--site-brand-svg-height\);fill:var\(--site-brand-svg-fill\)\}/,
    );
  } finally {
    site.cleanup();
  }
});

test("theme SCSS uses modules without @import or interpolated calc expressions", () => {
  const scssRoot = path.join(repoRoot, "assets", "scss");
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".scss")) files.push(full);
    }
  };
  walk(scssRoot);
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const relative = normalize(path.relative(repoRoot, file));
    assert.ok(!/@import\b/.test(source), `${relative} still uses @import`);
    assert.ok(!/calc\([^;]*#\{/.test(source), `${relative} interpolates Sass values inside calc()`);
  }
});
