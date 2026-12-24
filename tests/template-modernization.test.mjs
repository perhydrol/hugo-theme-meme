import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { startHugoServer } from "./lib/hugo-server.mjs";
import { buildSite, createSite, readExampleConfig, repoRoot } from "./lib/site.mjs";
import { captureBuiltSite, buildTemplateBaseline } from "./lib/template-baseline.mjs";
import { multilingualTemplateSite, richTemplateSite } from "./lib/template-fixture.mjs";

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function markerFor(relativePath) {
  return `TPL_${relativePath.replaceAll("/", "_").replaceAll(".", "_")}_TPL`;
}

function instrumentedThemePatches({ deletePaths = [] } = {}) {
  const layoutsRoot = path.join(repoRoot, "layouts");
  const patches = {};
  for (const file of walk(layoutsRoot)) {
    const relativeLayouts = path.relative(layoutsRoot, file).replaceAll("\\", "/");
    if (relativeLayouts.startsWith("partials/")) continue;
    const relativeTheme = `layouts/${relativeLayouts}`;
    const body = fs.readFileSync(file, "utf8");
    if (deletePaths.includes(relativeTheme)) {
      patches[relativeTheme] = null;
    } else if (body.includes('{{ define "main" }}')) {
      patches[relativeTheme] = body.replace(
        '{{ define "main" }}',
        `{{ define "main" }}${markerFor(relativeLayouts)}`,
      );
    } else if (relativeTheme === "layouts/_default/baseof.html") {
      patches[relativeTheme] = body.replace("</body>", `${markerFor(relativeLayouts)}</body>`);
    } else if (body.includes("</body>")) {
      patches[relativeTheme] = body.replace("</body>", `${markerFor(relativeLayouts)}</body>`);
    } else {
      patches[relativeTheme] = `${body}\n${markerFor(relativeLayouts)}\n`;
    }
  }
  for (const relativeTheme of deletePaths) {
    if (!(relativeTheme in patches) && relativeTheme.startsWith("layouts/")) {
      patches[relativeTheme] = null;
    }
  }
  return patches;
}

function markerIn(site, relativeOutput, marker) {
  const text = site.read(relativeOutput);
  return text.includes(marker);
}

test("structural output matches the frozen template modernization baseline", () => {
  const expected = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "tests", "fixtures", "template-baseline.json"), "utf8"),
  );
  const actual = buildTemplateBaseline();
  assert.deepEqual(actual, expected);
});

test("Hugo 0.173 template lookup hits the documented templates and keeps site overrides", () => {
  const site = buildSite({
    ...richTemplateSite(),
    themePatches: instrumentedThemePatches(),
  });
  try {
    const expectedHits = [
      ["index.html", "index.html"],
      ["posts/alpha/index.html", "_default/single.html"],
      ["posts/index.html", "_default/list.html"],
      ["posts/guides/index.html", "_default/list.html"],
      ["posts/guides/deep/index.html", "_default/list.html"],
      ["empty/index.html", "_default/list.html"],
      ["categories/index.html", "taxonomy/category.terms.html"],
      ["categories/parent/index.html", "_default/list.html"],
      ["tags/index.html", "taxonomy/tag.terms.html"],
      ["tags/shared/index.html", "_default/list.html"],
      ["404.html", "404.html"],
      ["search.json", "index.searchindex.json"],
      ["algolia.json", "index.algolia.json"],
      ["rss.xml", "index.sectionsrss.xml"],
      ["atom.xml", "index.sectionsatom.xml"],
    ];
    for (const [output, template] of expectedHits) {
      assert.ok(
        markerIn(site, output, markerFor(template)),
        `${output} should be rendered by layouts/${template}`,
      );
    }
    for (const output of ["index.html", "posts/alpha/index.html", "posts/index.html"]) {
      assert.ok(
        markerIn(site, output, markerFor("_default/baseof.html")),
        `${output} should use the shared base template`,
      );
    }
    assert.ok(
      !markerIn(site, "index.html", markerFor("taxonomy/terms.html")),
      "home should not fall back to the generic taxonomy template",
    );

    const fallback = buildSite({
      ...richTemplateSite(),
      themePatches: instrumentedThemePatches({
        deletePaths: ["layouts/taxonomy/category.terms.html"],
      }),
    });
    try {
      assert.ok(
        markerIn(fallback, "categories/index.html", markerFor("taxonomy/terms.html")),
        "removing the category list template should use the generic taxonomy fallback",
      );
      assert.ok(
        !markerIn(fallback, "categories/index.html", markerFor("taxonomy/category.terms.html")),
      );
    } finally {
      fallback.cleanup();
    }
  } finally {
    site.cleanup();
  }
});

test("site same-path overrides and a full page template win for every output", () => {
  const site = buildSite({
    ...richTemplateSite(),
    layouts: {
      "index.html": '{{ define "main" }}SITE_INDEX_OVERRIDE{{ end }}',
      "_default/single.html": '{{ define "main" }}SITE_SINGLE_OVERRIDE[{{ .Title }}]{{ end }}',
      "_default/list.html":
        '{{ define "main" }}SITE_LIST_OVERRIDE[{{ .Kind }}:{{ .Title }}]{{ end }}',
      "taxonomy/category.terms.html": '{{ define "main" }}SITE_CATEGORY_OVERRIDE{{ end }}',
      "taxonomy/tag.terms.html": '{{ define "main" }}SITE_TAG_OVERRIDE{{ end }}',
      "404.html":
        '<!DOCTYPE html><html lang="en"><body>SITE_404_OVERRIDE {{ i18n "pageNotFound" }}</body></html>',
      "index.searchindex.json": '{{ "SITE_SEARCH_OVERRIDE" | safeJS }}',
      "index.sectionsrss.xml": '{{ "SITE_RSS_OVERRIDE" | safeHTML }}',
    },
  });
  try {
    assert.match(site.read("index.html"), /SITE_INDEX_OVERRIDE/);
    assert.match(site.read("posts/alpha/index.html"), /SITE_SINGLE_OVERRIDE\[/);
    assert.match(site.read("posts/index.html"), /SITE_LIST_OVERRIDE\[section:/);
    assert.match(site.read("categories/index.html"), /SITE_CATEGORY_OVERRIDE/);
    assert.match(site.read("tags/index.html"), /SITE_TAG_OVERRIDE/);
    assert.match(site.read("404.html"), /SITE_404_OVERRIDE/);
    assert.match(site.read("search.json"), /SITE_SEARCH_OVERRIDE/);
    assert.match(site.read("rss.xml"), /SITE_RSS_OVERRIDE/);
  } finally {
    site.cleanup();
  }
});

test("custom partials and all six extension hooks win exactly once in order", () => {
  const site = buildSite({
    ...richTemplateSite(),
    layouts: {
      "partials/custom/head.html": "HOC_HEAD[{{ .Kind }}|{{ .RelPermalink }}]",
      "partials/custom/header.html": "HOC_HEADER[{{ .Kind }}|{{ .RelPermalink }}]",
      "partials/custom/content.html":
        '{{ $p := index . "$" }}{{ .Content }}HOC_CONTENT[{{ $p.Kind }}|{{ $p.RelPermalink }}]',
      "partials/custom/post-meta.html": "HOC_POST_META[{{ .Kind }}|{{ .RelPermalink }}]",
      "partials/custom/footer.html": "HOC_FOOTER[{{ .Kind }}|{{ .RelPermalink }}]",
      "partials/custom/script.html": '<script>window.__hoc = "HOC_SCRIPT[{{ .Kind }}]";</script>',
      "partials/utils/icon.html": '<span class="override-icon">HOC_ICON[{{ .name }}]</span>',
    },
  });
  try {
    const post = site.read("posts/alpha/index.html");
    const positions = [
      post.indexOf("HOC_HEAD["),
      post.indexOf("HOC_HEADER["),
      post.indexOf("HOC_POST_META["),
      post.indexOf("HOC_CONTENT["),
      post.indexOf("HOC_FOOTER["),
      post.indexOf("HOC_SCRIPT["),
    ];
    for (const position of positions) assert.ok(position >= 0, "all custom hooks should render");
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions,
    );
    for (const marker of [
      "HOC_SCRIPT[",
      "HOC_HEAD[page|/posts/alpha/]",
      "HOC_HEADER[page|/posts/alpha/]",
      "HOC_POST_META[page|/posts/alpha/]",
      "HOC_CONTENT[page|/posts/alpha/]",
      "HOC_FOOTER[page|/posts/alpha/]",
    ]) {
      assert.equal(post.split(marker).length - 1, 1, `${marker} should occur once`);
    }
    assert.match(post, /HOC_ICON\[search\]/, "ordinary site partial overrides still win");
  } finally {
    site.cleanup();
  }
});

test("list page year, month, zodiac, archive and pagination state stay local to each render", () => {
  const site = buildSite(richTemplateSite());
  try {
    const posts = site.read("posts/index.html");
    const years = [...posts.matchAll(/<h2 class="list-year">([^<]*)/g)].map((m) => m[1]);
    assert.deepEqual(years, ["2025", "2024", "2023", "2022"]);
    assert.equal((posts.match(/class="icon chinese-zodiac"/g) ?? []).length, 4);
    const months = [...posts.matchAll(/<h3 class="list-month">([^<]*)<\/h3>/g)].map((m) => m[1]);
    assert.deepEqual(months, ["June", "March", "January", "December", "February", "May"]);
    const titles = [...posts.matchAll(/class="list-item-title"[^>]*>([^<]+)</g)].map((m) =>
      m[1].trim(),
    );
    assert.deepEqual(titles, [
      "Deep Guide",
      "Alpha &quot;quoted&quot; &amp; &lt;tag&gt;",
      "Gamma 2025",
      "Beta 2024",
      "Chinese New Year",
      "Hidden On Homepage",
    ]);

    const guides = site.read("posts/guides/index.html");
    assert.match(guides, /Deep Guide/);
    assert.doesNotMatch(guides, /Gamma 2025/);
    assert.deepEqual(
      [...guides.matchAll(/<h2 class="list-year">([^<]*)/g)].map((m) => m[1]),
      ["2025"],
    );

    const empty = site.read("empty/index.html");
    assert.match(empty, /Empty Section/);
    assert.doesNotMatch(empty, /class="list-year"/);

    const child = site.read("categories/child/index.html");
    assert.deepEqual(
      [...child.matchAll(/class="list-item-title"[^>]*>([^<]+)</g)].map((m) => m[1].trim()),
      ["Deep Guide", "Alpha &quot;quoted&quot; &amp; &lt;tag&gt;"],
    );

    const archives = site.read("archives/index.html");
    assert.match(archives, /Hidden On Homepage/);
    assert.match(archives, /Chinese New Year/);

    const home = site.read("index.html");
    const homeTitles = [...home.matchAll(/class="summary-title-link u-url">([^<]+)</g)].map((m) =>
      m[1].trim(),
    );
    assert.deepEqual(homeTitles, [
      "Deep Guide",
      "Alpha &quot;quoted&quot; &amp; &lt;tag&gt;",
      "Gamma 2025",
    ]);
    assert.doesNotMatch(home, /Hidden On Homepage/);
    const page2 = site.read("page/2/index.html");
    const page2Titles = [...page2.matchAll(/class="summary-title-link u-url">([^<]+)</g)].map((m) =>
      m[1].trim(),
    );
    assert.deepEqual(page2Titles, ["Beta 2024", "Chinese New Year"]);
    assert.match(page2, /\/js\/meme\.min\.[0-9a-f]{64}\.js/);
    assert.doesNotMatch(page2, /\/js\/fedishare\.min\./);
    const fedishare = site.read("fedishare.html");
    assert.match(fedishare, /\/js\/fedishare\.min\.[0-9a-f]{64}\.js/);
    assert.doesNotMatch(fedishare, /\/js\/meme\.min\./);
  } finally {
    site.cleanup();
  }

  const toggles = buildSite({
    ...richTemplateSite(),
    overrides: [
      `[params]
groupByMonth = false
chineseZodiac = false
i18nMonth = false
i18nYear = false
`,
    ],
  });
  try {
    const posts = toggles.read("posts/index.html");
    assert.doesNotMatch(posts, /chinese-zodiac/);
    assert.doesNotMatch(posts, /<h3 class="list-month">/);

    const i18nSite = buildSite({
      config: readExampleConfig("zh-cn"),
      overrides: [
        `timeZone = "UTC"
[params]
mainSections = ["posts"]
chineseZodiac = true
i18nYear = true
`,
      ],
      content: {
        "posts/a.md": "---\ntitle: A\ndate: 2025-01-01T00:00:00Z\n---\nA\n",
        "posts/b.md": "---\ntitle: B\ndate: 2024-01-01T00:00:00Z\n---\nB\n",
      },
    });
    try {
      const html = i18nSite.read("posts/index.html");
      assert.match(html, /<h2 class="list-year">二〇二五/);
      assert.match(html, /<h2 class="list-year">二〇二四/);
    } finally {
      i18nSite.cleanup();
    }
  } finally {
    toggles.cleanup();
  }
});

test("page params override site defaults and tolerate unset, explicit false, zero and empty values", () => {
  const config = readExampleConfig("en");
  const site = buildSite({
    config,
    overrides: [
      `timeZone = "UTC"
[params]
mainSections = ["posts"]
enableTOC = true
displayCategory = true
displayPostMeta = false
`,
    ],
    content: {
      "posts/default.md": "---\ntitle: Default\ndate: 2025-01-02T00:00:00Z\n---\n\n## H2\n\nBody\n",
      "posts/disabled.md":
        "---\ntitle: Disabled\ndate: 2025-01-01T00:00:00Z\ntoc: false\ndisplayCategory: false\nmeta: true\n---\n\n## H2\n\nBody\n",
      "posts/empty.md":
        "---\ntitle: Empty\ndate: 2024-01-01T00:00:00Z\ntags: []\ncategories: []\n---\n\nBody\n",
    },
  });
  try {
    const defaultPage = site.read("posts/default/index.html");
    assert.match(defaultPage, /<nav class="contents">/);
    assert.match(defaultPage, /class="post-meta"/);
    assert.doesNotMatch(site.read("posts/disabled/index.html"), /<nav class="contents">/);
    assert.doesNotMatch(site.read("posts/disabled/index.html"), /post-meta-item category/);
    assert.match(site.read("posts/disabled/index.html"), /class="post-meta"/);
    assert.match(site.read("posts/empty/index.html"), /Empty/);
  } finally {
    site.cleanup();
  }

  const emptyMain = buildSite({
    config,
    overrides: [
      `timeZone = "UTC"
[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = []
enableAlgoliaSearch = true
`,
    ],
    content: {
      "posts/ignored.md": "---\ntitle: Ignored\ndate: 2025-01-01T00:00:00Z\n---\nBody\n",
    },
  });
  try {
    assert.equal(JSON.parse(emptyMain.read("search.json")).length, 0);
    assert.equal(JSON.parse(emptyMain.read("algolia.json")).length, 0);
    assert.doesNotMatch(emptyMain.read("rss.xml"), /<item>/);
    assert.doesNotMatch(emptyMain.read("atom.xml"), /<entry>/);
  } finally {
    emptyMain.cleanup();
  }
});

test("data and language helpers read site overrides and modern Hugo APIs", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [`timeZone = "UTC"\n[params]\nmainSections = ["posts"]\n`],
    content: {
      "posts/data.md": "---\ntitle: Data\ndate: 2025-01-01T00:00:00Z\n---\nBody\n",
    },
    data: {
      "custom_probe.toml": '[callers]\nmarker = "SITE_DATA_OVERRIDE_7f3a"\n',
    },
    layouts: {
      "_default/single.html": `{{ define "main" }}DATA={{ index (partial "utils/site-data.html" .) "custom_probe" "callers" "marker" }}|LANG={{ partial "utils/language-code.html" . }}|ICON={{ partial "utils/icon.html" (dict "$" . "name" "search") }}{{ end }}`,
    },
  });
  try {
    const html = site.read("posts/data/index.html");
    assert.match(html, /DATA=SITE_DATA_OVERRIDE_7f3a\|LANG=en\|ICON=/);
    assert.match(html, /class="icon search"/);
  } finally {
    site.cleanup();
  }

  const multi = buildSite(multilingualTemplateSite());
  try {
    for (const [lang, locale, title] of [
      ["en", "en-US", "English Shared"],
      ["de", "de-DE", "Deutsch Geteilt"],
      ["ja", "ja-JP", "日本語共有"],
    ]) {
      const html = multi.read(`${lang}/posts/shared/index.html`);
      assert.match(html, new RegExp(`<html lang="${locale}"`));
      assert.match(html, /id="lang-switcher"/);
      assert.ok(html.includes(title));
      assert.match(html, /Deutsch/);
      assert.match(html, /日本語/);
    }
    const missing = multi.read("en/posts/only-en/index.html");
    assert.doesNotMatch(missing, /href="\/docs\/de\/posts\/only-en\/"/);
    const deHome = multi.read("de/index.html");
    assert.doesNotMatch(deHome, /Only English/);
  } finally {
    multi.cleanup();
  }
});

test("titles, descriptions, Markdown and feeds keep text, HTML, URL and JSON contexts separate", () => {
  const title = `Quotes "A" & 'B' <tag> 中文 日本語`;
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `timeZone = "UTC"
[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = ["posts"]
enableAlgoliaSearch = true
algoliaAppId = "escape-app"
algoliaApiKey = "escape-key"
algoliaIndexName = "escape-index"
`,
    ],
    content: {
      "posts/escape.md": `---\ntitle: ${JSON.stringify(title)}\ndate: 2025-02-02T00:00:00Z\ndescription: "Desc \\"quoted\\" & <angle>"\nsubtitle: "Sub *em* & <b>raw</b>"\ntags: ["q&a"]\ncategories: ["C<1"]\n---\n\nBody with **bold**, \`<code>\`, &amp; entity and <span data-x="1">trusted</span>.\n\n[Link](/posts/escape/) and ![Alt](/img.png)\n`,
    },
    layouts: {
      "_markup/render-link.html":
        '<a class="custom-link" href="{{ .Destination | safeURL }}">{{ .Text }}</a>',
      "_markup/render-image.html":
        '<img class="custom-image" src="{{ .Destination | safeURL }}" alt="{{ .Text }}" />',
    },
  });
  try {
    const html = site.read("posts/escape/index.html");
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/);
    assert.ok(titleMatch);
    assert.ok(!titleMatch[1].includes("<tag>"));
    assert.match(titleMatch[1], /&lt;tag&gt;/);
    assert.match(titleMatch[1], /&amp;/);
    assert.match(html, /property="og:title" content="[^"]*&lt;tag&gt;/);
    assert.match(html, /class="custom-link" href="\/posts\/escape\/"/);
    assert.match(html, /class="custom-image" src="\/img.png" alt="Alt"/);
    assert.match(html, /<span data-x="1">trusted<\/span>/);
    assert.doesNotMatch(html, /&amp;amp; entity/);
    assert.match(html, /&amp; entity/);
    for (const match of html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    )) {
      assert.doesNotThrow(() => JSON.parse(match[1]), "JSON-LD must stay valid JSON");
    }

    const search = JSON.parse(site.read("search.json"));
    const entry = search.find((item) => item.uri === "/posts/escape/");
    assert.equal(entry.title.trim(), title);
    assert.equal(entry.subtitle.trim(), "Sub em & raw");
    assert.equal(entry.description.trim(), "Desc “quoted” &");
    assert.match(entry.content, /Body with bold/);
    assert.doesNotMatch(entry.content, /<strong>/);
    assert.match(site.read("algolia.json"), /custom-link/);
    const rss = site.read("rss.xml");
    assert.match(rss, /&lt;tag&gt;/);
    assert.ok(!rss.includes("<title>" + title + "</title>"));
  } finally {
    site.cleanup();
  }
});

test("section tree helpers return local data without sharing page state", () => {
  const site = buildSite({
    ...richTemplateSite(),
    overrides: [
      ...richTemplateSite().overrides,
      `[params]
categoryBy = "sections"
displayPosts = true
displayPostsCount = true
`,
    ],
    layouts: {
      "_default/single.html":
        '{{ define "main" }}{{ partial "pages/tree-sections.html" . }}{{ end }}',
    },
  });
  try {
    const tree = site.read("posts/alpha/index.html");
    assert.match(tree, /href="\/posts\/" class="category-item">posts<\/a>/);
    assert.match(tree, /href="\/posts\/guides\/" class="category-item">Guides<\/a>/);
    assert.match(tree, /href="\/posts\/guides\/deep\/" class="category-item">Deep Guides<\/a>/);
    assert.match(tree, /class="list-posts"/);
    assert.match(tree, /class="category-count">\(/);
  } finally {
    site.cleanup();
  }

  const meta = buildSite({
    ...richTemplateSite(),
    overrides: [
      ...richTemplateSite().overrides,
      `[params]
categoryBy = "sections"
`,
    ],
  });
  try {
    const guide = meta.read("posts/guides/deep/guide/index.html");
    const links = [
      ...guide.matchAll(/<a href="([^"]+)" class="category-link p-category">([^<]+)<\/a>/g),
    ].map((match) => [match[1], match[2]]);
    assert.deepEqual(links, [
      ["/posts/", "posts"],
      ["/posts/guides/", "Guides"],
      ["/posts/guides/deep/", "Deep Guides"],
    ]);
  } finally {
    meta.cleanup();
  }
});

test("local and Algolia search indexes preserve selection, order, fields, types and formats", () => {
  const site = buildSite(richTemplateSite());
  try {
    const search = JSON.parse(site.read("search.json"));
    const algolia = JSON.parse(site.read("algolia.json"));
    const expectedOrder = [
      "/posts/guides/deep/guide/",
      "/posts/alpha/",
      "/posts/gamma/",
      "/posts/beta/",
      "/posts/chinese/",
      "/posts/hidden/",
    ];
    assert.deepEqual(
      search.map((entry) => entry.uri),
      expectedOrder,
    );
    assert.deepEqual(
      algolia.map((entry) => entry.relpermalink),
      expectedOrder,
    );

    const alphaSearch = search.find((entry) => entry.uri === "/posts/alpha/");
    assert.deepEqual(Object.keys(alphaSearch).sort(), [
      "categories",
      "content",
      "description",
      "subtitle",
      "tags",
      "title",
      "uri",
    ]);
    assert.equal(alphaSearch.title.trim(), 'Alpha "quoted" & <tag>');
    assert.equal(alphaSearch.subtitle.trim(), "Subtitle with emphasis & code");
    assert.equal(alphaSearch.description.trim(), "Description with Markdown &");
    assert.deepEqual(alphaSearch.categories, ["Parent", "Child"]);
    assert.deepEqual(alphaSearch.tags, ["shared", "common"]);
    assert.match(alphaSearch.content, /Paragraph with bold, italic/);
    assert.doesNotMatch(alphaSearch.content, /<p>|<strong>|<a /);
    const withoutOptional = search.find((entry) => entry.uri === "/posts/chinese/");
    assert.equal(withoutOptional.subtitle, undefined);
    assert.equal(withoutOptional.description.trim(), "");

    const alphaAlgolia = algolia.find((entry) => entry.relpermalink === "/posts/alpha/");
    assert.deepEqual(Object.keys(alphaAlgolia).sort(), [
      "categories",
      "content",
      "date",
      "description",
      "fuzzywordcount",
      "kind",
      "lang",
      "lastmod",
      "objectID",
      "publishdate",
      "relpermalink",
      "section",
      "summary",
      "tags",
      "title",
      "url",
      "wordcount",
    ]);
    assert.equal(typeof alphaAlgolia.objectID, "string");
    assert.equal(typeof alphaAlgolia.date, "number");
    assert.equal(typeof alphaAlgolia.lastmod, "number");
    assert.equal(typeof alphaAlgolia.publishdate, "number");
    assert.equal(typeof alphaAlgolia.wordcount, "number");
    assert.equal(typeof alphaAlgolia.fuzzywordcount, "number");
    assert.equal(alphaAlgolia.kind, "page");
    assert.equal(alphaAlgolia.lang, "en");
    assert.equal(alphaAlgolia.section, "posts");
    assert.equal(alphaAlgolia.title.trim(), 'Alpha "quoted" & <tag>');
    assert.equal(alphaAlgolia.url, "http://127.0.0.1:1314/posts/alpha/");
    assert.deepEqual(alphaAlgolia.categories, "posts");
    assert.match(alphaAlgolia.content, /<p>|<strong>/);
    assert.match(alphaAlgolia.summary, /<p>|<strong>/);
  } finally {
    site.cleanup();
  }

  const variant = buildSite({
    ...richTemplateSite(),
    overrides: [
      ...richTemplateSite().overrides,
      `[params]
displayPostDescription = false
displayCategory = true
categoryBy = "sections"
enablePostTags = false
`,
    ],
  });
  try {
    const search = JSON.parse(variant.read("search.json"));
    const alpha = search.find((entry) => entry.uri === "/posts/alpha/");
    assert.deepEqual(alpha.categories, ["posts"]);
    assert.equal(alpha.description, undefined);
    assert.equal(alpha.tags, undefined);
    const algolia = JSON.parse(variant.read("algolia.json"));
    const alphaAlgolia = algolia.find((entry) => entry.relpermalink === "/posts/alpha/");
    assert.deepEqual(alphaAlgolia.tags, ["shared", "common"]);
    assert.equal(alphaAlgolia.categories, "posts");
  } finally {
    variant.cleanup();
  }
});

test("RSS and Atom isolate entries, nested sections, empty sites and multilingual paths", () => {
  const categoryFeed = buildSite({
    ...richTemplateSite(),
    overrides: [
      `[params]
mainSections = ["posts"]
categoryBy = "sections"
feedFooter = "Read [original]({{ .Permalink }})"
`,
    ],
  });
  try {
    const rss = categoryFeed.read("rss.xml");
    const atom = categoryFeed.read("atom.xml");
    assert.equal((rss.match(/<item>/g) ?? []).length, 6);
    assert.equal((atom.match(/<entry>/g) ?? []).length, 6);
    assert.equal((rss.match(/<guid isPermaLink="true">/g) ?? []).length, 6);
    assert.equal((atom.match(/<id>/g) ?? []).length, 7);
    assert.match(rss, /<link>http:\/\/127\.0\.0\.1:1314\/posts\/guides\/deep\/guide\/<\/link>/);
    assert.match(atom, /<id>http:\/\/127\.0\.0\.1:1314\/posts\/guides\/deep\/guide\/<\/id>/);
    const guideStart = rss.indexOf("/posts/guides/deep/guide/");
    const nextItem = rss.indexOf("<item>", guideStart);
    const guideItem = rss.slice(guideStart, nextItem === -1 ? undefined : nextItem);
    assert.match(
      guideItem,
      /<category domain="http:\/\/127\.0\.0\.1:1314\/posts\/">posts<\/category>/,
    );
    assert.match(
      guideItem,
      /<category domain="http:\/\/127\.0\.0\.1:1314\/posts\/guides\/">guides<\/category>/,
    );
    assert.match(
      guideItem,
      /<category domain="http:\/\/127\.0\.0\.1:1314\/posts\/guides\/deep\/">deep<\/category>/,
    );
    assert.match(guideItem, /http:\/\/127\.0\.0\.1:1314\/posts\/guides\/deep\/guide\//);
    assert.match(
      guideItem,
      /Read &lt;a href=&#34;http:\/\/127\.0\.0\.1:1314\/posts\/guides\/deep\/guide\/&#34;/,
    );
    assert.match(guideItem, /original&lt;\/a&gt;/);
    assert.ok(!guideItem.includes("Hidden On Homepage"));
  } finally {
    categoryFeed.cleanup();
  }

  const empty = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `timeZone = "UTC"
[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = ["posts"]
`,
    ],
    content: { "about/index.md": "---\ntitle: About\n---\nAbout\n" },
  });
  try {
    assert.doesNotMatch(empty.read("rss.xml"), /<item>/);
    assert.doesNotMatch(empty.read("atom.xml"), /<entry>/);
    assert.equal(JSON.parse(empty.read("search.json")).length, 0);
    assert.equal(JSON.parse(empty.read("algolia.json")).length, 0);
  } finally {
    empty.cleanup();
  }

  const single = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `timeZone = "UTC"
[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = ["posts"]
`,
    ],
    content: {
      "posts/one.md": "---\ntitle: One\ndate: 2025-01-01T00:00:00Z\n---\nOne body\n",
    },
  });
  try {
    assert.equal((single.read("rss.xml").match(/<item>/g) ?? []).length, 1);
    assert.equal((single.read("atom.xml").match(/<entry>/g) ?? []).length, 1);
    assert.equal(JSON.parse(single.read("search.json")).length, 1);
    assert.equal(JSON.parse(single.read("algolia.json")).length, 1);
  } finally {
    single.cleanup();
  }

  const multi = buildSite({
    ...multilingualTemplateSite(),
    overrides: [
      ...multilingualTemplateSite().overrides,
      `[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
enableAlgoliaSearch = true
algoliaAppId = "multi-app"
algoliaApiKey = "multi-key"
algoliaIndexName = "multi-index"
`,
    ],
  });
  try {
    const enSearch = JSON.parse(multi.read("en/search.json"));
    const deSearch = JSON.parse(multi.read("de/search.json"));
    const jaSearch = JSON.parse(multi.read("ja/search.json"));
    assert.deepEqual(
      enSearch.map((entry) => entry.uri),
      ["/docs/en/posts/shared/", "/docs/en/posts/only-en/"],
    );
    assert.deepEqual(
      deSearch.map((entry) => entry.uri),
      ["/docs/de/posts/shared/"],
    );
    assert.deepEqual(
      jaSearch.map((entry) => entry.uri),
      ["/docs/ja/posts/shared/"],
    );
    assert.match(multi.read("en/rss.xml"), /http:\/\/127\.0\.0\.1:1314\/docs\/en\//);
    assert.ok(!multi.read("en/rss.xml").includes("/docs/de/"));
    assert.ok(!multi.read("de/rss.xml").includes("/docs/en/"));
  } finally {
    multi.cleanup();
  }
});

test("output format combinations and edits stay unique without stale entries", () => {
  const base = {
    config: readExampleConfig("en"),
    overrides: [
      `timeZone = "UTC"
[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = ["posts"]
enableAlgoliaSearch = true
algoliaAppId = "combo-app"
algoliaApiKey = "combo-key"
algoliaIndexName = "combo-index"
`,
    ],
  };
  const content = {
    "posts/a.md": "---\ntitle: First\ndate: 2025-01-02T00:00:00Z\n---\nFirst body\n",
    "posts/b.md": "---\ntitle: Second\ndate: 2025-01-01T00:00:00Z\n---\nSecond body\n",
  };
  for (const homeOutputs of [
    ["HTML", "SectionsRSS"],
    ["HTML", "SectionsAtom"],
    ["HTML", "SearchIndex"],
    ["HTML", "Algolia"],
    ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"],
  ]) {
    const site = buildSite({
      ...base,
      overrides: [
        ...base.overrides,
        `[outputs]\nhome = [${homeOutputs.map((item) => JSON.stringify(item)).join(", ")}]\n`,
      ],
      content,
    });
    try {
      if (homeOutputs.includes("SectionsRSS")) {
        assert.equal((site.read("rss.xml").match(/<item>/g) ?? []).length, 2);
      }
      if (homeOutputs.includes("SectionsAtom")) {
        assert.equal((site.read("atom.xml").match(/<entry>/g) ?? []).length, 2);
      }
      if (homeOutputs.includes("SearchIndex")) {
        assert.equal(JSON.parse(site.read("search.json")).length, 2);
      }
      if (homeOutputs.includes("Algolia")) {
        assert.equal(JSON.parse(site.read("algolia.json")).length, 2);
      }
    } finally {
      site.cleanup();
    }
  }

  const site = createSite({ ...base, content });
  try {
    assert.equal(site.status, 0, site.stderr);
    site.writeSource(
      "content/posts/a.md",
      "---\ntitle: First Edited\ndate: 2025-01-02T00:00:00Z\n---\nEdited body\n",
    );
    site.rebuild();
    assert.equal(site.status, 0, site.stderr);
    assert.equal(JSON.parse(site.read("search.json")).length, 2);
    assert.equal(JSON.parse(site.read("algolia.json")).length, 2);
    assert.ok(site.read("search.json").includes("First Edited"));
    assert.ok(!site.read("search.json").includes('"First"'));
    assert.equal((site.read("rss.xml").match(/<item>/g) ?? []).length, 2);
    assert.equal((site.read("atom.xml").match(/<entry>/g) ?? []).length, 2);
    assert.ok(site.read("rss.xml").includes("First Edited"));
    assert.ok(site.read("atom.xml").includes("First Edited"));
    assert.ok(!site.read("rss.xml").includes("First body"));
  } finally {
    site.cleanup();
  }
});

test("Hugo server incremental rebuild refreshes search and feeds without duplicates", async () => {
  const site = createSite(richTemplateSite());
  assert.equal(site.status, 0, `${site.stdout}\n${site.stderr}`);
  const server = await startHugoServer(site);
  try {
    await server.waitFor("search.json", (text) => JSON.parse(text).length === 6);
    await server.waitFor("rss.xml", (text) => (text.match(/<item>/g) ?? []).length === 6);
    site.writeSource(
      "content/posts/alpha.md",
      `---
title: "Alpha Incremental"
date: 2025-03-15T10:00:00Z
lastmod: 2025-03-16T11:30:00Z
categories: ["Parent", "Child"]
tags: ["shared", "common"]
---

Incremental body.
`,
    );

    const searchText = await server.waitFor("search.json", (text) =>
      text.includes("Alpha Incremental"),
    );
    const search = JSON.parse(searchText);
    assert.equal(search.length, 6);
    assert.equal(new Set(search.map((entry) => entry.uri)).size, 6);
    assert.ok(!searchText.includes('"Alpha \\"quoted\\""'));

    const algoliaText = await server.waitFor("algolia.json", (text) =>
      text.includes("Alpha Incremental"),
    );
    const algolia = JSON.parse(algoliaText);
    assert.equal(algolia.length, 6);
    assert.equal(new Set(algolia.map((entry) => entry.relpermalink)).size, 6);

    const rss = await server.waitFor("rss.xml", (text) => text.includes("Alpha Incremental"));
    assert.equal((rss.match(/<item>/g) ?? []).length, 6);
    assert.equal((rss.match(/<guid isPermaLink="true">/g) ?? []).length, 6);
    const atom = await server.waitFor("atom.xml", (text) => text.includes("Alpha Incremental"));
    assert.equal((atom.match(/<entry>/g) ?? []).length, 6);
    assert.ok(!atom.includes("Alpha &quot;quoted&quot;"));
  } finally {
    await server.close();
    site.cleanup();
  }
});

test("site render hooks override theme render hooks", () => {
  for (const file of ["render-heading.html", "render-image.html", "render-link.html"]) {
    assert.ok(fs.existsSync(path.join(repoRoot, "layouts", "_markup", file)), file);
  }
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = ["posts"]
`,
    ],
    content: {
      "posts/hooks.md":
        "---\ntitle: Hooks\ndate: 2025-01-01T00:00:00Z\n---\n\n## Hooked Heading\n\n[Link](https://example.test/a) ![Pic](/pic.png)\n",
    },
    layouts: {
      "_markup/render-heading.html":
        '<h{{ .Level }} data-hook="heading" id="{{ .Anchor }}">{{ .Text }}</h{{ .Level }}>',
      "_markup/render-link.html":
        '<a data-hook="link" href="{{ .Destination | safeURL }}">{{ .Text }}</a>',
      "_markup/render-image.html":
        '<img data-hook="image" src="{{ .Destination | safeURL }}" alt="{{ .Text }}">',
    },
  });
  try {
    const html = site.read("posts/hooks/index.html");
    assert.match(html, /<h2 data-hook="heading" id="hooked-heading">Hooked Heading<\/h2>/);
    assert.doesNotMatch(html, /class="anchor-link"/);
    assert.doesNotMatch(html, /class="headings"/);
    assert.match(html, /<a data-hook="link" href="https:\/\/example\.test\/a">Link<\/a>/);
    assert.doesNotMatch(html, /<a href="https:\/\/example\.test\/a"[^>]*target="_blank"/);
    assert.match(html, /<img data-hook="image" src="\/pic\.png" alt="Pic">/);
    assert.doesNotMatch(html, /<span class="caption">/);
    const search = JSON.parse(site.read("search.json"));
    assert.doesNotMatch(search[0].content, /data-hook/);
    const algolia = JSON.parse(site.read("algolia.json"));
    assert.match(algolia[0].content, /data-hook="heading"/);
    assert.match(algolia[0].content, /data-hook="link"/);
    assert.match(algolia[0].content, /data-hook="image"/);
  } finally {
    site.cleanup();
  }
});

test("render hooks cover headings, links and images while regex-only transforms stay", () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `timeZone = "UTC"
[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]
[params]
mainSections = ["posts"]
enableEmphasisPoint = true
enableTOC = true
`,
    ],
    content: {
      "posts/hooks.md": `---
title: Hook Coverage
date: 2025-01-01T00:00:00Z
description: "Description with [Docs](https://example.test/docs)"
---

## Heading With *Em* {#custom-id .heading-class data-x="1"}

Paragraph with drop cap, ..中文.. emphasis point and footnote[^1].

[Internal](/about/) and [External](https://example.test/a "External title").

![Alt text](/pic.png "Picture title")

| A | B |
| - | - |
| 1 | 2 |

[^1]: Footnote body.
`,
      "posts/no-toc.md": `---
title: No TOC
date: 2025-01-02T00:00:00Z
toc: false
---

## No TOC Heading
`,
      "posts/no-anchor.md": `---
title: No Anchor
date: 2025-01-03T00:00:00Z
anchor: false
---

## No Anchor Heading
`,
    },
  });
  try {
    const html = site.read("posts/hooks/index.html");
    assert.match(
      html,
      /<h2 id="custom-id" class="heading-class" data-x="1"><a href="#custom-id" class="anchor-link" aria-label="custom-id">/,
    );
    assert.match(
      html,
      /<a href="#contents:custom-id" class="headings">Heading With <em>Em<\/em><\/a><\/h2>/,
    );
    assert.match(html, /<a href="\/about\/">Internal<\/a>/);
    assert.match(
      html,
      /<a href="https:\/\/example\.test\/a" target="_blank" rel="noopener" title="External title">External<\/a>/,
    );
    assert.match(
      html,
      /<img src="\/pic\.png" alt="Alt text" title="Picture title"><span class="caption">※ Picture title<\/span>/,
    );
    assert.doesNotMatch(html, /<img[^>]*srcset=/);
    assert.match(html, /<span class="drop-cap">P<\/span>aragraph/);
    assert.match(html, /<em class="emphasis-point">中文<\/em>/);
    assert.match(html, /class="caption"/);
    assert.match(html, /<div class="table-container"><table/);
    assert.match(html, /id="fn:1"/);
    assert.match(
      html,
      /class="post-description p-summary">\s*Description with <a href="https:\/\/example\.test\/docs" target="_blank" rel="noopener">Docs<\/a>/,
    );

    const home = site.read("index.html");
    assert.doesNotMatch(home, /class="anchor-link"/);
    assert.doesNotMatch(home, /class="headings"/);
    assert.doesNotMatch(home, /<span class="caption">/);

    const noTOC = site.read("posts/no-toc/index.html");
    assert.match(noTOC, /<a href="#no-toc-heading" class="anchor-link"/);
    assert.doesNotMatch(noTOC, /class="headings"/);

    const noAnchor = site.read("posts/no-anchor/index.html");
    assert.doesNotMatch(noAnchor, /class="anchor-link"/);
    assert.match(
      noAnchor,
      /<a href="#contents:no-anchor-heading" class="headings">No Anchor Heading<\/a>/,
    );
  } finally {
    site.cleanup();
  }

  const variant = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `timeZone = "UTC"
[params]
mainSections = ["posts"]
hrefTargetBlank = false
enableCaption = false
enableAnchorLink = false
anchorIcon = ""
anchorSymbol = "@"
headingsOpt = "3-6"
linkHeadingsToTOC = false
`,
    ],
    content: {
      "posts/variant.md": `---
title: Variant
date: 2025-01-01T00:00:00Z
---

## Level Two

### Level Three

[External](https://example.test/b "B")

![Alt](/img.png "Title")
`,
    },
  });
  try {
    const html = variant.read("posts/variant/index.html");
    assert.match(html, /<h2 id="level-two">Level Two<\/h2>/);
    assert.match(
      html,
      /<h3 id="level-three"><span class="anchor-link" aria-hidden="true">@<\/span>Level Three<\/h3>/,
    );
    assert.doesNotMatch(html, /class="headings"/);
    assert.match(html, /<a href="https:\/\/example\.test\/b" title="B">External<\/a>/);
    assert.doesNotMatch(html, /https:\/\/example\.test\/b"[^>]*target="_blank"/);
    assert.match(html, /<img src="\/img\.png" alt="Alt" title="Title">/);
    assert.doesNotMatch(html, /<span class="caption">/);
  } finally {
    variant.cleanup();
  }
});

test("pages expose a skip link, current menu state and semantic summary containers", () => {
  const site = buildSite(richTemplateSite());
  try {
    const home = site.read("index.html");
    assert.match(home, /<body>\s*<a class="skip-link" href="#main">[^<]+<\/a>/);
    assert.match(home, /<main class="main single" id="main">/);
    assert.match(home, /<div class="summary p-summary">/);
    const searchTemplate = home.match(/<template id="search-result" hidden>([\s\S]*?)<\/template>/);
    assert.ok(searchTemplate, "rich fixture should render the search result template");
    assert.match(searchTemplate[1], /<div class="summary"><\/div>/);
    assert.doesNotMatch(home, /<summary\b/);

    const categories = site.read("categories/index.html");
    const activeItem = categories.match(/<li class="menu-item active">[\s\S]*?<\/li>/);
    assert.ok(activeItem, "rich fixture should mark a current menu item");
    assert.match(activeItem[0], /<a href="\/categories\/" aria-current="page"/);

    const post = site.read("posts/alpha/index.html");
    assert.match(post, /<a class="skip-link" href="#main">[^<]+<\/a>/);
    assert.match(post, /<main class="main single" id="main">/);
    assert.doesNotMatch(post, /<summary\b/);

    assert.match(site.read("404.html"), /<main class="fof" id="main">/);
  } finally {
    site.cleanup();
  }

  for (const homeLayout of ["poetry", "footage"]) {
    const site = buildSite({
      ...richTemplateSite(),
      overrides: [...richTemplateSite().overrides, `[params]\nhomeLayout = "${homeLayout}"\n`],
    });
    try {
      assert.match(site.read("index.html"), /<main class="home" id="main">/);
    } finally {
      site.cleanup();
    }
  }
});

test("share page robots directive uses a content attribute and suppresses canonical", () => {
  const site = buildSite({
    ...richTemplateSite(),
    layouts: {
      "_default/single.html":
        '{{ .Scratch.Set "share_page" true }}{{ partial "head.html" . }}<body><main id="main"></main></body>',
    },
  });
  try {
    const html = site.read("posts/alpha/index.html");
    assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
    assert.doesNotMatch(html, /name="robots" value=/);
    assert.doesNotMatch(html, /rel="canonical"/);
  } finally {
    site.cleanup();
  }
});

test("entry stylesheet keeps local state and every language labels the skip link", () => {
  const scss = fs.readFileSync(path.join(repoRoot, "assets", "scss", "main.scss"), "utf8");
  assert.doesNotMatch(scss, /\.Scratch\b/);

  const i18nDir = path.join(repoRoot, "i18n");
  for (const file of fs.readdirSync(i18nDir).filter((name) => name.endsWith(".toml"))) {
    const text = fs.readFileSync(path.join(i18nDir, file), "utf8");
    assert.match(
      text,
      /^\[skipToContent\]\r?\nother = "[^"]+"$/m,
      `${file} should define a skipToContent label`,
    );
  }
});
