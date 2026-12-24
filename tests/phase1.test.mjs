import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
    buildSite,
    createSite,
    dependencyUrls,
    readExampleConfig,
    readLegacyConfig,
    repoRoot,
} from "./lib/site.mjs";

const allFeatures = `
[params]
mainSections = ["posts"]
enableKaTeX = true
enableMathJax = true
enableMermaid = true
enableComments = true
autoLoadComments = true
enableGitalk = true
enableGiscus = true
enableUtterances = true
enableValine = true
enableCopy = true
displayBusuanziPagePV = true
displayBusuanziSiteUVAndPV = true
enableAlgoliaSearch = true
algoliaAppId = "test-app"
algoliaApiKey = "test-key"
algoliaIndexName = "test-index"
`;

function withSite(options, fn) {
    const site = buildSite(options);
    try {
        return fn(site);
    } finally {
        site.cleanup();
    }
}

test("example configs no longer enable default lib paths", () => {
    for (const language of ["en", "zh-cn", "zh-tw"]) {
        const config = readExampleConfig(language);
        const activePathLines = config
            .split(/\r?\n/)
            .filter((line) => /^\s*(clipboard|instantsearch|gitalk|gitalk_css|instantpage|katex|katex_css|katex_mhchem|katex_auto_render|lunr|lunr_tinyseg|lunr_stemmer|lunr_lang|mathjax|medium_zoom|mermaid|qrcode|valine|busuanzi|utterances|giscus)\s*=/.test(line));
        assert.deepEqual(activePathLines, [], `${language} still has active default paths`);
        assert.match(config, /#\s*qrcode\s*=/);
        assert.match(config, /#\s*giscus\s*=/);
        assert.match(config, /#\s*medium_zoom\s*=/);
    }
});

test("all three updated example configs build with the local theme", () => {
    for (const language of ["en", "zh-cn", "zh-tw"]) {
        withSite({ config: readExampleConfig(language) }, (site) => {
            assert.ok(site.exists("posts/lab-post/index.html"), `${language} did not render the post`);
        });
    }
});

test("legacy config still overrides every default path", () => {
    withSite({ config: readLegacyConfig() }, (site) => {
        const html = site.read("posts/lab-post/index.html");
        const urls = dependencyUrls(site);
        for (const url of [
            "https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js",
            "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js",
            "https://cdn.jsdelivr.net/npm/medium-zoom@latest/dist/medium-zoom.min.js",
            "https://cdn.jsdelivr.net/npm/instant.page@5.1.0/instantpage.min.js",
        ]) {
            assert.ok(urls.includes(url), `legacy URL missing: ${url}`);
        }
        assert.ok(!urls.some((url) => url.includes("medium-zoom@1.1.2")));
        const scripts = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]);
        assert.deepEqual(scripts, [
            "https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js",
            scripts[1],
            "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js",
            "https://cdn.jsdelivr.net/npm/medium-zoom@latest/dist/medium-zoom.min.js",
            "https://cdn.jsdelivr.net/npm/instant.page@5.1.0/instantpage.min.js",
        ]);
        assert.match(scripts[1], /^\/js\/meme\.min\.[0-9a-f]+\.js$/);
    });
});

test("default paths resolve from the manifest with exact versions", () => {
    withSite({ config: readExampleConfig("en"), overrides: [allFeatures] }, (site) => {
        const text = dependencyUrls(site).join("\n");
        for (const fragment of [
            "/npm/clipboard-polyfill@2.8.6/dist/clipboard-polyfill.min.js",
            "/npm/instantsearch.js@2.10.5/dist/instantsearch.min.js",
            "/npm/gitalk@1.8.0/dist/gitalk.min.js",
            "/npm/gitalk@1.8.0/dist/gitalk.css",
            "/npm/instant.page@5.2.0/instantpage.js",
            "/npm/katex@0.19.1/dist/katex.min.js",
            "/npm/katex@0.19.1/dist/katex.min.css",
            "/npm/katex@0.19.1/dist/contrib/mhchem.min.js",
            "/npm/katex@0.19.1/dist/contrib/auto-render.min.js",
            "/npm/lunr@2.3.9/lunr.min.js",
            "/npm/mathjax@3.1.2/es5/tex-mml-chtml.js",
            "/npm/medium-zoom@1.1.2/dist/medium-zoom.min.js",
            "/npm/mermaid@8.8.3/dist/mermaid.min.js",
            "/npm/qrcode-generator@2.0.4/dist/qrcode.js",
            "/npm/valine@1.4.14/dist/Valine.min.js",
            "https://giscus.app/client.js",
            "https://utteranc.es/client.js",
            "https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js",
        ]) {
            assert.ok(text.includes(fragment), `missing default dependency: ${fragment}`);
        }
        assert.ok(!text.includes("@latest"), "a floating version is still emitted");
    });
});

test("custom host, single override and complete service URLs are joined correctly", () => {
    const overrides = [
        allFeatures,
        `
[params.lib]
host = "https://cdn.example.test/lib"
[params.lib.path]
gitalk_css = "/custom/gitalk.css"
giscus = "https://comments.example.test/giscus.js"
utterances = "https://comments.example.test/utterances.js"
busuanzi = "https://comments.example.test/busuanzi.js"
`,
    ];
    withSite({ config: readExampleConfig("en"), overrides }, (site) => {
        const urls = dependencyUrls(site);
        const text = urls.join("\n");
        assert.ok(text.includes("https://cdn.example.test/lib/custom/gitalk.css"));
        assert.ok(text.includes("https://cdn.example.test/lib/npm/gitalk@1.8.0/dist/gitalk.min.js"));
        assert.ok(text.includes("https://cdn.example.test/lib/npm/katex@0.19.1/dist/katex.min.js"));
        assert.ok(text.includes("https://comments.example.test/giscus.js"));
        assert.ok(text.includes("https://comments.example.test/utterances.js"));
        assert.ok(text.includes("https://comments.example.test/busuanzi.js"));
        assert.ok(!text.includes("cdn.jsdelivr.net"));
        assert.ok(!text.includes("cdn.example.test/libhttps://"));
        assert.ok(!text.includes("cdn.example.test/lib/npm/gitalk@1.8.0/dist/gitalk.css"));
    });
});

test("local deployment keeps root-relative paths and does not prefix services", () => {
    const overrides = [
        allFeatures,
        `
[params.lib]
host = "/"
[params.lib.path]
qrcode = "js/qrcode.min.js"
katex = "js/katex.min.js"
katex_css = "js/katex.min.css"
katex_mhchem = "js/mhchem.min.js"
katex_auto_render = "js/auto-render.min.js"
gitalk = "js/gitalk.min.js"
gitalk_css = "js/gitalk.css"
`,
    ];
    withSite({ config: readExampleConfig("en"), overrides }, (site) => {
        const text = site.text().replace(/\\\//g, "/");
        for (const local of [
            "/js/qrcode.min.js",
            "/js/katex.min.js",
            "/js/katex.min.css",
            "/js/mhchem.min.js",
            "/js/auto-render.min.js",
            "/js/gitalk.min.js",
            "/js/gitalk.css",
        ]) {
            assert.ok(text.includes(local), `local path missing: ${local}`);
        }
        assert.ok(!text.includes("//js/qrcode.min.js"));
        assert.ok(!text.includes("cdn.jsdelivr.net/npm/qrcode"));
        assert.ok(text.includes("https://giscus.app/client.js"));
        assert.ok(!text.includes("giscus.app/npm/"));
    });
});

test("changing one manifest version updates all of its resources but keeps overrides", () => {
    const manifest = fs
        .readFileSync(path.join(repoRoot, "data", "dependencies.toml"), "utf8")
        .replace('version = "0.19.1"', 'version = "9.9.9"');
    const overrides = [
        allFeatures,
        `
[params.lib.path]
katex_css = "/custom/katex.css"
`,
    ];
    withSite(
        {
            config: readExampleConfig("en"),
            overrides,
            data: { "dependencies.toml": manifest },
        },
        (site) => {
            const text = dependencyUrls(site).join("\n");
            assert.ok(text.includes("katex@9.9.9/dist/katex.min.js"));
            assert.ok(text.includes("katex@9.9.9/dist/contrib/mhchem.min.js"));
            assert.ok(text.includes("katex@9.9.9/dist/contrib/auto-render.min.js"));
            assert.ok(!text.includes("katex@0.19.1/dist/katex.min.js"));
            assert.ok(text.includes("https://cdn.jsdelivr.net/custom/katex.css"));
            assert.ok(!text.includes("katex@9.9.9/dist/katex.min.css"));
            assert.ok(text.includes("medium-zoom@1.1.2"));
        },
    );
});

test("site data with another root key does not collide with the meme namespace", () => {
    withSite(
        {
            config: readExampleConfig("en"),
            data: { "dependencies.toml": '[sitedata]\nfoo = "bar"\n' },
        },
        (site) => {
            const text = dependencyUrls(site).join("\n");
            assert.ok(text.includes("medium-zoom@1.1.2"));
        },
    );
});

test("unknown resource types fail the build and name the requested type", () => {
    const site = createSite({
        config: 'baseURL = "http://127.0.0.1:1314/"\ntitle = "error test"\ntheme = "meme"\n',
        content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
        layouts: {
            "index.html": '{{ partial "utils/lib.html" (dict "$" . "type" "no-such-resource") }}',
        },
    });
    try {
        assert.notEqual(site.status, 0);
        const output = `${site.stdout}\n${site.stderr}`;
        assert.match(output, /no-such-resource/);
        assert.match(output, /missing field/);
    } finally {
        site.cleanup();
    }
});

test("missing manifest fields fail the build and identify resource and field", () => {
    const broken = fs
        .readFileSync(path.join(repoRoot, "data", "dependencies.toml"), "utf8")
        .replace(/\[meme\.npm\.katex\]\s*\n\s*version = "0\.19\.1"\s*\n/, "[meme.npm.katex]\n");
    const site = createSite({
        config: 'baseURL = "http://127.0.0.1:1314/"\ntitle = "error test"\ntheme = "meme"\n',
        content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
        layouts: {
            "index.html": '{{ partial "utils/lib.html" (dict "$" . "type" "katex") }}',
        },
        data: { "dependencies.toml": broken },
    });
    try {
        assert.notEqual(site.status, 0);
        const output = `${site.stdout}\n${site.stderr}`;
        assert.match(output, /katex/);
        assert.match(output, /version/);
    } finally {
        site.cleanup();
    }
});

test("lunr-lang errors when the language placeholder has no language", () => {
    const site = createSite({
        config: 'baseURL = "http://127.0.0.1:1314/"\ntitle = "error test"\ntheme = "meme"\n',
        content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
        layouts: {
            "index.html": '{{ partial "utils/lib.html" (dict "$" . "type" "lunr-lang") }}',
        },
    });
    try {
        assert.notEqual(site.status, 0);
        const output = `${site.stdout}\n${site.stderr}`;
        assert.match(output, /lunr-lang/);
        assert.match(output, /"lang"/);
    } finally {
        site.cleanup();
    }
});

test("a missing service entry fails and names the service field", () => {
    const broken = fs
        .readFileSync(path.join(repoRoot, "data", "dependencies.toml"), "utf8")
        .replace(/^\s*giscus = .*\r?\n/m, "");
    const site = createSite({
        config: 'baseURL = "http://127.0.0.1:1314/"\ntitle = "error test"\ntheme = "meme"\n',
        content: { "posts/a.md": "---\ntitle: A\n---\nbody\n" },
        layouts: {
            "index.html": '{{ partial "utils/lib.html" (dict "$" . "type" "giscus") }}',
        },
        data: { "dependencies.toml": broken },
    });
    try {
        assert.notEqual(site.status, 0);
        const output = `${site.stdout}\n${site.stderr}`;
        assert.match(output, /giscus/);
        assert.match(output, /services\.giscus/);
    } finally {
        site.cleanup();
    }
});
