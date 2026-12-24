import test from "node:test";
import assert from "node:assert/strict";
import { buildSite, readExampleConfig } from "./lib/site.mjs";

const allDisabled = `[params]
mainSections = ["posts"]
enableKaTeX = false
enableMathJax = false
enableMermaid = false
enableComments = false
enableMediumZoom = false
enableInstantPage = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableCopy = false
enablePostShare = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
`;

test("all dependency-driven features disabled: no third-party dependency URLs in output", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [allDisabled],
        content: {
            "posts/plain.md": "---\ntitle: Plain\ndate: 2026-12-01\n---\nPlain text only.\n",
        },
    });
    try {
        const text = site.text();
        for (const fragment of [
            "cdn.jsdelivr.net/npm/",
            "giscus.app/client.js",
            "utteranc.es/client.js",
            "busuanzi.ibruce.info",
            "instant.page@",
            "qrcode-generator@",
            "katex@",
            "lunr@",
        ]) {
            assert.ok(!text.includes(fragment), `disabled build still emits: ${fragment}`);
        }
    } finally {
        site.cleanup();
    }
});

test("all four upgraded features enabled together uses the pinned 2026 targets", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [`
defaultContentLanguage = "de"
languageCode = "de"
[params]
mainSections = ["posts"]
enableKaTeX = true
enableInstantPage = true
enableLunrSearch = true
enablePostShare = true
postShareItems = ["qrcode"]
enableMediumZoom = false
enableComments = false
enableCopy = false
enableAlgoliaSearch = false
enableMathJax = false
enableMermaid = false
`],
        content: {
            "posts/all.md": "---\ntitle: Kombiniert\ndate: 2026-12-01\n---\nInline $E=mc^2$.\n",
        },
    });
    try {
        const text = site.text().replace(/\\\//g, "/");
        for (const fragment of [
            "/npm/katex@0.19.1/dist/katex.min.js",
            "/npm/instant.page@5.2.0/instantpage.js",
            "/npm/qrcode-generator@2.0.4/dist/qrcode.js",
            "/npm/lunr-languages@1.24.0/min/lunr.de.min.js",
            "/npm/lunr@2.3.9/lunr.min.js",
        ]) {
            assert.ok(text.includes(fragment), `combined enabled build missing: ${fragment}`);
        }
    } finally {
        site.cleanup();
    }
});
