import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildSite, createSite, readExampleConfig, repoRoot } from "./lib/site.mjs";

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function publicText(site) {
  return walk(site.publicDir)
    .map((file) => fs.readFileSync(file, "utf8"))
    .join("\n");
}

function publicBytesContains(site, needle) {
  return walk(site.publicDir).some((file) => fs.readFileSync(file).includes(needle));
}

function configValue(text, key) {
  const match = text.match(new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, "m"));
  assert.ok(match, `missing config value ${key}`);
  return match[1];
}

function integrityEntries() {
  const text = fs.readFileSync(path.join(repoRoot, "data", "third_party_integrity.toml"), "utf8");
  return [...text.matchAll(/\[\[meme\.files\]\]([\s\S]*?)(?=\[\[meme\.files\]\]|$)/g)].map(
    (match) => {
      const block = match[1];
      return {
        type: configValue(block, "type"),
        lang: /^\s*lang\s*=/m.test(block) ? configValue(block, "lang") : null,
        path: configValue(block, "path"),
        sha384: configValue(block, "sha384"),
        source: configValue(block, "source"),
      };
    },
  );
}

function integrityFor(type, lang = null) {
  const entry = integrityEntries().find(
    (item) => item.type === type && (lang === null || item.lang === lang),
  );
  assert.ok(entry, `missing integrity entry for ${type}${lang ? `:${lang}` : ""}`);
  return entry;
}

function htmlIntegrity(value) {
  return value.replaceAll("&#43;", "+").replaceAll("&amp;", "&");
}

const allFeatures = (extra = "") => `[params]
mainSections = ["posts"]
enableKaTeX = true
enableMathJax = true
enableMermaid = true
enableComments = true
autoLoadComments = true
enableDisqus = true
disqusShortname = "example"
enableValine = true
valineAppId = "fake-app"
valineAppKey = "fake-key"
enableUtterances = true
utterancesRepo = "owner/repo"
enableGiscus = true
giscusRepo = "owner/repo"
giscusRepoId = "repo-id"
giscusCategory = "General"
giscusCategoryId = "category-id"
giscusMapping = "pathname"
giscusLang = "en"
enableRemark42 = true
remark42Host = "https://remark.example.test"
enableCopy = true
displayBusuanziPagePV = true
displayBusuanziSiteUVAndPV = true
enableAlgoliaSearch = true
algoliaAppId = "test-app"
algoliaApiKey = "test-search-key"
algoliaIndexName = "test-index"
enablePostShare = true
postShareItems = ["qrcode"]
enableMediumZoom = true
enableInstantPage = true
enableLunrSearch = true
${extra}
`;

test("Gitalk is skipped with one warning and no secret reaches output", () => {
  const secret = "FAKE_GITALK_SECRET_MUST_NOT_LEAK_9f2c";
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableComments = true
enableGitalk = true
gitalkClientID = "fake-client-id"
gitalkClientSecret = "${secret}"
gitalkRepo = "owner/repo"
gitalkOwner = "owner"
enableGiscus = true
giscusRepo = "owner/repo"
giscusRepoId = "repo-id"
giscusCategory = "General"
giscusCategoryId = "category-id"
giscusLang = "en"
`,
    ],
  });
  try {
    assert.equal((site.stderr.match(/Gitalk was skipped/g) ?? []).length, 1, site.stderr);
    assert.match(site.stderr, /docs\/gitalk-migration\.md/);
    assert.ok(!site.stderr.includes(secret));
    assert.ok(!site.stdout.includes(secret));
    assert.ok(!publicBytesContains(site, secret), "fake secret leaked into output");
    const html = site.read("posts/lab-post/index.html");
    assert.ok(!html.includes("gitalk-container"));
    assert.ok(!html.includes("gitalk@"));
    assert.ok(!html.includes("gitalkClientSecret"));
    assert.ok(html.includes('data-meme-comments="giscus"'));
    assert.ok(html.includes('id="giscus"'));
  } finally {
    site.cleanup();
  }
});

test("direct gitalk resource types are no longer available to custom templates", () => {
  for (const resourceType of ["gitalk", "gitalk-css"]) {
    const site = createSite({
      config: `baseURL = "http://127.0.0.1:1314/"\ntitle = "error test"\ntheme = "meme"\n[params]\nmainSections = ["posts"]\n`,
      content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
      layouts: {
        "index.html": `{{ partial "utils/lib.html" (dict "$" . "type" "${resourceType}") }}`,
      },
    });
    try {
      assert.notEqual(site.status, 0);
      const output = `${site.stdout}\n${site.stderr}`;
      assert.match(output, /unknown resource type/);
      assert.ok(output.includes(resourceType));
    } finally {
      site.cleanup();
    }
  }
});

test("Valine keeps compatible loading, warns once, and never logs credential values", () => {
  const appId = "FAKE_VALINE_APP_ID_77";
  const appKey = "FAKE_VALINE_APP_KEY_88";
  const server = "https://valine-proxy.example.test/1.1";
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableComments = true
enableValine = true
valineAppId = "${appId}"
valineAppKey = "${appKey}"
valineServerURLs = "${server}"
`,
    ],
  });
  try {
    assert.equal((site.stderr.match(/Valine uses LeanCloud/g) ?? []).length, 1, site.stderr);
    assert.match(site.stderr, /2027-01-12/);
    assert.match(site.stderr, /docs\/valine-migration\.md/);
    assert.ok(!site.stderr.includes(appId));
    assert.ok(!site.stderr.includes(appKey));
    const html = site.read("posts/lab-post/index.html");
    assert.ok(html.includes('id="vcomments"'));
    const match = html.match(
      /<script type="application\/json" data-meme-comments="valine">([\s\S]*?)<\/script>/,
    );
    assert.ok(match, "Valine JSON configuration is missing");
    const config = JSON.parse(match[1]);
    assert.equal(config.provider, "valine");
    assert.equal(config.serverURLs, server);
    assert.match(config.src, /valine@1\.4\.14\/dist\/Valine\.min\.js$/);
  } finally {
    site.cleanup();
  }
});

test("Google Analytics supports only validated GA4 gtag and warns on legacy forms", () => {
  const disabled = buildSite({
    config: readExampleConfig("en"),
    overrides: [`[params]\nmainSections = ["posts"]\n`],
  });
  try {
    const text = disabled.text();
    for (const marker of [
      "googletagmanager.com/gtag",
      "google-analytics.com/analytics.js",
      "google-analytics.com",
    ]) {
      assert.ok(!text.includes(marker), `${marker} emitted while disabled`);
    }
  } finally {
    disabled.cleanup();
  }

  for (const [name, params, warningPattern] of [
    [
      "legacy analytics",
      'trackingCodeType = "analytics"\ntrackingID = "G-VALID123"',
      /legacy analytics/,
    ],
    [
      "UA id with gtag",
      'trackingCodeType = "gtag"\ntrackingID = "UA-123456-1"',
      /Universal Analytics/,
    ],
    [
      "invalid id",
      'trackingCodeType = "gtag"\ntrackingID = "not-a-measurement-id"',
      /GA4 G- measurement ID/,
    ],
  ]) {
    const site = buildSite({
      config: readExampleConfig("en"),
      overrides: [
        `[params]
mainSections = ["posts"]
enableGoogleAnalytics = true
${params}
`,
      ],
    });
    try {
      const warnings = site.stderr.match(/MemE: .*docs\/third-party-services\.md/g) ?? [];
      assert.equal(warnings.length, 1, `${name}: ${site.stderr}`);
      assert.match(warnings[0], warningPattern);
      const html = site.read("posts/lab-post/index.html");
      assert.ok(!html.includes("googletagmanager.com"));
      assert.ok(!html.includes("google-analytics.com"));
      assert.ok(!html.includes("gtag('config'"));
      assert.ok(!html.includes("UA-123456-1"));
    } finally {
      site.cleanup();
    }
  }

  const valid = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableGoogleAnalytics = true
trackingCodeType = "gtag"
trackingID = "G-TEST123"
`,
    ],
  });
  try {
    assert.ok(
      !/Google Analytics requires|Universal Analytics|legacy analytics/i.test(valid.stderr),
    );
    const html = valid.read("posts/lab-post/index.html");
    assert.equal(
      (html.match(/https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-TEST123/g) ?? []).length,
      1,
    );
    assert.equal((html.match(/gtag\('config', 'G-TEST123'\)/g) ?? []).length, 1);
    assert.equal(
      (html.match(/rel="preconnect" href="https:\/\/www\.googletagmanager\.com"/g) ?? []).length,
      1,
    );
  } finally {
    valid.cleanup();
  }
});

test("lazy third-party mode emits config and trigger without early service connection", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
lazyLoadThirdParty = true
enableGoogleAnalytics = true
trackingCodeType = "gtag"
trackingID = "G-LAZY123"
yandexMetrikaId = "998877"
displayBusuanziPagePV = true
displayBusuanziSiteUVAndPV = true
enableGoogleAutoAds = true
enableGoogleAdUnits = true
googleAdClient = "ca-pub-123456789"
googleAdSlot = "1234567890"
`,
    ],
  });
  try {
    const html = site.read("posts/lab-post/index.html");
    for (const marker of [
      'rel="preconnect" href="https://www.googletagmanager.com"',
      "adsbygoogle = window.adsbygoogle",
    ]) {
      assert.ok(!html.includes(marker), `lazy mode connected early: ${marker}`);
    }
    assert.ok(
      !/<script[^>]+src="[^"]*(?:googletagmanager|mc\.yandex|busuanzi|pagead2)/.test(html),
      "lazy mode rendered a service script tag before interaction",
    );
    assert.ok(
      !/<link[^>]+rel="preconnect"[^>]*(?:googletagmanager|yandex|busuanzi|pagead2)/.test(html),
    );
    assert.ok(html.includes('id="third-party-load-button"'));
    const configMatch = html.match(
      /<script type="application\/json" id="third-party-deferred-config">([\s\S]*?)<\/script>/,
    );
    assert.ok(configMatch, "deferred config missing");
    const config = JSON.parse(configMatch[1]);
    assert.deepEqual(config.services.map((service) => service.kind).sort(), [
      "adsense",
      "busuanzi",
      "google-analytics",
      "yandex-metrika",
    ]);
    const ga = config.services.find((service) => service.kind === "google-analytics");
    assert.equal(ga.id, "G-LAZY123");
    assert.match(ga.src, /googletagmanager\.com\/gtag\/js\?id=G-LAZY123$/);
    const ads = config.services.find((service) => service.kind === "adsense");
    assert.equal(ads.client, "ca-pub-123456789");
    assert.equal(ads.autoAds, true);
    assert.equal(ads.adUnits, true);
  } finally {
    site.cleanup();
  }
});

test("same-origin example builds with local fonts, assets and no hosted defaults", () => {
  const config = readExampleConfig("same-origin");
  const site = buildSite({ config });
  try {
    const html = site.read("posts/lab-post/index.html");
    const text = site.text();
    for (const marker of [
      "cdn.jsdelivr.net",
      "fonts.googleapis.com",
      "fonts.gstatic.com",
      "giscus.app/client.js",
      "utteranc.es/client.js",
      "busuanzi.ibruce.info",
      "googletagmanager.com",
      "mc.yandex.ru",
      "pagead2.googlesyndication.com",
    ]) {
      assert.ok(!text.includes(marker), `same-origin build references ${marker}`);
    }
    assert.ok(!html.includes('rel="preconnect"'));
    assert.ok(html.includes("/vendor/katex/katex.min.js"));
    assert.ok(html.includes("/vendor/katex/katex.min.css"));
    assert.ok(html.includes("/vendor/lunr/lunr.min.js"));
    assert.ok(
      text.includes("/vendor/clipboard-polyfill/clipboard-polyfill.js"),
      "copy fallback is not mapped to the local vendor path",
    );

    const cssFile = site.files().find((file) => /meme\.min\.[0-9a-f]+\.css$/.test(file));
    assert.ok(cssFile);
    const css = fs.readFileSync(path.join(site.publicDir, cssFile), "utf8");
    assert.match(css, /url\("?\/fonts\/glyph-correction\.woff2"?\)/);
    assert.ok(site.exists("fonts/glyph-correction.woff2"));
    assert.ok(!text.includes("https://cdn."));
  } finally {
    site.cleanup();
  }
});

test("integrity manifest is self-consistent and covers every pinned npm asset", () => {
  const entries = integrityEntries();
  const manifest = fs.readFileSync(path.join(repoRoot, "data", "dependencies.toml"), "utf8");
  assert.ok(entries.length >= 30);
  for (const entry of entries) {
    assert.match(entry.sha384, /^sha384-[A-Za-z0-9+/]+=*$/);
    assert.equal(entry.source, `https://cdn.jsdelivr.net${entry.path}`);
    const pathMatch = entry.path.match(/^\/npm\/([^@]+)@([^/]+)\/(.+)$/);
    assert.ok(pathMatch, `invalid entry path ${entry.path}`);
    const [, pkg, version, asset] = pathMatch;
    assert.ok(
      new RegExp(
        `\\[meme\\.npm\\.(?:"${pkg.replaceAll(".", "\\.")}"|${pkg.replaceAll(".", "\\.")})\\]`,
      ).test(manifest),
      `manifest lacks ${pkg}`,
    );
    assert.match(manifest, new RegExp(`version = "${version.replaceAll(".", "\\.")}"`));
    assert.ok(
      manifest.includes(asset) ||
        (entry.type === "lunr-lang" && manifest.includes("min/lunr.%s.min.js")),
      `manifest lacks asset ${asset}`,
    );
  }
});

test("third-party SRI applies to static and dynamic assets while services stay unverified", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [allFeatures("enableThirdPartySRI = true")],
  });
  try {
    const html = site.read("posts/lab-post/index.html");
    const scriptTags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map((match) => ({
      raw: match[0],
      src: match[1].replaceAll("&amp;", "&"),
    }));
    const tagFor = (fragment) => {
      const tag = scriptTags.find((item) => item.src.includes(fragment));
      assert.ok(tag, `missing script tag for ${fragment}`);
      return tag.raw;
    };
    for (const [fragment, entry] of [
      ["lunr@2.3.9/lunr.min.js", integrityFor("lunr")],
      ["instantsearch.js@5.0.1", integrityFor("instantsearch")],
      ["algoliasearch@5.68.0", integrityFor("algoliasearch")],
      ["qrcode-generator@2.0.4", integrityFor("qrcode")],
      ["instant.page@5.2.0", integrityFor("instantpage")],
      ["mermaid@9.4.3", integrityFor("mermaid")],
    ]) {
      const tag = tagFor(fragment);
      assert.ok(
        htmlIntegrity(tag).includes(`integrity="${entry.sha384}"`),
        `static tag missing integrity for ${fragment}: ${tag}`,
      );
      assert.ok(tag.includes('crossorigin="anonymous"'), `missing crossorigin for ${fragment}`);
    }
    const katexCss = html.match(
      /<link rel="stylesheet" href="[^"]*katex@0\.19\.1\/dist\/katex\.min\.css"[^>]*>/,
    );
    assert.ok(katexCss, "KaTeX stylesheet link missing");
    assert.ok(
      htmlIntegrity(katexCss[0]).includes(`integrity="${integrityFor("katex-css").sha384}"`),
    );
    assert.ok(katexCss[0].includes('crossorigin="anonymous"'));

    for (const [id, type] of [
      ["katex-config", "katex"],
      ["mathjax-config", "mathjax"],
      ["medium-zoom-config", "medium-zoom"],
    ]) {
      const match = html.match(
        new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`),
      );
      assert.ok(match, `missing ${id}`);
      const parsed = JSON.parse(match[1]);
      const value = parsed.integrity ?? parsed.coreIntegrity ?? parsed.autoRenderIntegrity;
      assert.ok(value, `${id} has no integrity value`);
      if (type === "katex") {
        assert.equal(parsed.coreIntegrity, integrityFor("katex").sha384);
        assert.equal(parsed.autoRenderIntegrity, integrityFor("katex-auto-render").sha384);
        assert.equal(parsed.mhchemIntegrity, integrityFor("katex-mhchem").sha384);
      } else {
        assert.equal(parsed.integrity, integrityFor(type).sha384);
      }
    }
    const qrcodeConfig = html.match(
      /<script type="application\/json" id="qrcode-config">([\s\S]*?)<\/script>/,
    );
    assert.ok(qrcodeConfig);

    const busuanziTag = scriptTags.find((item) => item.src.includes("busuanzi.ibruce.info"));
    assert.ok(busuanziTag, "busuanzi service script missing");
    assert.ok(!busuanziTag.raw.includes("integrity="));
    assert.ok(!busuanziTag.raw.includes("crossorigin="));

    const giscusConfig = html.match(
      /<script type="application\/json" data-meme-comments="giscus">([\s\S]*?)<\/script>/,
    );
    assert.ok(giscusConfig);
    assert.ok(!giscusConfig[1].includes("integrity"));
  } finally {
    site.cleanup();
  }
});

test("rewritten third-party URLs require an explicit integrity decision", () => {
  const minimal = (extra) => `[params]
mainSections = ["posts"]
enableInstantPage = true
enableThirdPartySRI = true
[params.lib]
host = "https://cdn.example.test"
${extra}
`;
  const failing = createSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableHeader = false
enableBackToTop = false
enableBackToTopAutoHide = false
enableDarkMode = false
enableNavToggle = false
enableLangToggle = false
enableCopy = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableForceHTTPS = false
enablePostShare = false
enableMathJax = false
enableKaTeX = false
enableMermaid = false
enableMediumZoom = false
enableInstantPage = true
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
enableThirdPartySRI = true
[params.lib]
host = "https://cdn.example.test"
`,
    ],
    content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
  });
  // theme is assigned automatically; rewrite without duplicate theme key is handled by createSite.
  try {
    assert.notEqual(failing.status, 0);
    const output = `${failing.stdout}\n${failing.stderr}`;
    assert.match(output, /params\.lib\.integrity\.instantpage/);
    assert.match(output, /rewritten URL/);
  } finally {
    failing.cleanup();
  }

  const optedOut = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableHeader = false
enableBackToTop = false
enableBackToTopAutoHide = false
enableDarkMode = false
enableNavToggle = false
enableLangToggle = false
enableCopy = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableForceHTTPS = false
enablePostShare = false
enableMathJax = false
enableKaTeX = false
enableMermaid = false
enableMediumZoom = false
enableInstantPage = true
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
enableThirdPartySRI = true
[params.lib]
host = "https://cdn.example.test"
[params.lib.integrity]
instantpage = "none"
`,
    ],
    content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
  });
  try {
    const html = optedOut.read("posts/a/index.html");
    const tag = html.match(/<script[^>]*instantpage\.js[^>]*>/);
    assert.ok(tag);
    assert.ok(!tag[0].includes("integrity="));
  } finally {
    optedOut.cleanup();
  }

  const explicit = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableHeader = false
enableBackToTop = false
enableBackToTopAutoHide = false
enableDarkMode = false
enableNavToggle = false
enableLangToggle = false
enableCopy = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableForceHTTPS = false
enablePostShare = false
enableMathJax = false
enableKaTeX = false
enableMermaid = false
enableMediumZoom = false
enableInstantPage = true
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
enableThirdPartySRI = true
[params.lib]
host = "https://cdn.example.test"
[params.lib.integrity]
instantpage = "${integrityFor("instantpage").sha384}"
`,
    ],
    content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
  });
  try {
    const html = explicit.read("posts/a/index.html");
    const tag = html.match(/<script[^>]*instantpage\.js[^>]*>/);
    assert.ok(tag);
    assert.ok(htmlIntegrity(tag[0]).includes(`integrity="${integrityFor("instantpage").sha384}"`));
  } finally {
    explicit.cleanup();
  }

  const invalid = createSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableHeader = false
enableBackToTop = false
enableBackToTopAutoHide = false
enableDarkMode = false
enableNavToggle = false
enableLangToggle = false
enableCopy = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableForceHTTPS = false
enablePostShare = false
enableMathJax = false
enableKaTeX = false
enableMermaid = false
enableMediumZoom = false
enableInstantPage = true
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
enableThirdPartySRI = true
[params.lib]
host = "https://cdn.example.test"
[params.lib.integrity]
instantpage = "sha384-not valid!"
`,
    ],
    content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
  });
  try {
    assert.notEqual(invalid.status, 0);
    assert.match(`${invalid.stdout}\n${invalid.stderr}`, /invalid integrity digest/);
  } finally {
    invalid.cleanup();
  }
});

test("changing a manifest version requires a matching integrity entry", () => {
  const manifest = fs
    .readFileSync(path.join(repoRoot, "data", "dependencies.toml"), "utf8")
    .replace('version = "0.19.1"', 'version = "9.9.9"');
  const site = createSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableHeader = false
enableBackToTop = false
enableBackToTopAutoHide = false
enableDarkMode = false
enableNavToggle = false
enableLangToggle = false
enableCopy = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableForceHTTPS = false
enablePostShare = false
enableMathJax = false
enableKaTeX = true
enableMermaid = false
enableMediumZoom = false
enableInstantPage = false
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
enableThirdPartySRI = true
`,
    ],
    content: { "posts/a.md": "---\ntitle: A\n---\nbody $x^2$\n" },
    data: { "dependencies.toml": manifest },
  });
  try {
    assert.notEqual(site.status, 0);
    const output = `${site.stdout}\n${site.stderr}`;
    assert.match(output, /missing integrity entry/);
    assert.match(output, /katex@9\.9\.9/);
  } finally {
    site.cleanup();
  }
});

test("special-character titles are JSON-escaped in comments configuration", () => {
  const title = `He said "hi" </script><script>window.__xss=1</script> & 中文`;
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableComments = true
enableDisqus = true
disqusShortname = "example"
`,
    ],
    content: {
      "posts/special.md": `---\ntitle: ${JSON.stringify(title)}\ndate: 2026-12-01\n---\nBody with <b>text</b> & quotes.\n`,
    },
  });
  try {
    const html = site.read("posts/special/index.html");
    assert.ok(!html.includes("</script><script>window.__xss=1</script>"));
    const match = html.match(
      /<script type="application\/json" data-meme-comments="disqus">([\s\S]*?)<\/script>/,
    );
    assert.ok(match);
    const config = JSON.parse(match[1]);
    assert.equal(config.pageTitle.trim(), title);
    assert.equal(config.provider, "disqus");
  } finally {
    site.cleanup();
  }
});

test("local Fediverse instance input takes precedence over build-time remote data", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
fetchFediverseInstances = true
`,
    ],
    data: {
      "fediverse_instances.toml": `[[meme.domains]]
domain = "local.example.test"
softwarename = "mastodon"
score = "100"
active_users_monthly = "1000"
`,
    },
  });
  try {
    assert.ok(!site.stderr.includes("Failed retrieving the list of Fediverse instances"));
    const fedishare = site.read("fedishare.html");
    assert.ok(fedishare.includes("local.example.test"));
    assert.ok(!fedishare.includes("mastodon.social</option>"));
  } finally {
    site.cleanup();
  }
});
