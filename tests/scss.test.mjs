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

test("SCSS arithmetic uses math.div and preserves computed spacing, transitions, and padding", () => {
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
    assert.match(
      css,
      /\.drop-cap\{float:left;font-size:48px;margin-right:16px;margin-top:8px;line-height:32px\}/,
    );
    assert.match(css, /\.list-item ::before\{[^}]*width:5\.3333333333px;height:5\.3333333333px/);
    assert.match(css, /\.anchor-link\{opacity:var\(--anchor-opacity\);transition:all \.25s\}/);
    assert.match(css, /(?:^|})code\{padding:2px 4px;/);
    assert.match(css, /:root\{--max-width: 752px\}/);
    assert.match(css, /:root\{--header-height: 57\.888px\}/);
    assert.match(css, /@media\(max-width: 752px\)/);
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
    assert.match(
      css,
      /\.drop-cap\{float:left;font-size:60px;margin-right:30px;margin-top:8px;line-height:50px\}/,
    );
    assert.match(css, /\.list-item ::before\{[^}]*width:6\.6666666667px;height:6\.6666666667px/);
    assert.match(css, /\.anchor-link\{opacity:var\(--anchor-opacity\);transition:all \.4s\}/);
    assert.match(css, /(?:^|})code\{padding:2\.5px 5px;/);
    assert.match(css, /:root\{--max-width: 1100px\}/);
    assert.match(css, /:root\{--header-height: 72\.36px\}/);
    assert.match(css, /@media\(max-width: 1100px\)/);
  } finally {
    custom.cleanup();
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
    assert.match(css, /:root\{--theme-name: "dark";--color-primary:hsl\(210, 50%, 40%\)/);
    assert.match(css, /:root\[data-theme=light\]\{--theme-name: "light"/);
    assert.match(css, /@media\(prefers-color-scheme: light\)/);
    assert.ok(css.includes("--color-primary-h:210;"));
    assert.ok(css.includes("--color-primary-h:123;"));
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
      css.includes('.bridge-light{--theme-name: "light";--color-primary:hsl(220, 90%, 56%);'),
      "light-theme should remain available",
    );
    assert.ok(
      css.includes('.bridge-dark{--theme-name: "dark";--color-primary:hsl(201, 65%, 62%);'),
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
