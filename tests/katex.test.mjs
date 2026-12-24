import test from "node:test";
import assert from "node:assert/strict";
import { buildSite, dependencyUrls, readExampleConfig, readLegacyConfig } from "./lib/site.mjs";

const override = `
[params]
mainSections = ["posts"]
enableKaTeX = true
enableMediumZoom = false
enableInstantPage = false
enableLunrSearch = false
enableComments = false
enableCopy = false
enablePostShare = false
`;

test("KaTeX 0.19.1 updates all four assets together", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [override],
        content: { "posts/katex.md": "---\ntitle: KaTeX\n---\n$E=mc^2$\n" },
    });
    try {
        const text = dependencyUrls(site).join("\n");
        for (const suffix of [
            "/npm/katex@0.19.1/dist/katex.min.js",
            "/npm/katex@0.19.1/dist/katex.min.css",
            "/npm/katex@0.19.1/dist/contrib/mhchem.min.js",
            "/npm/katex@0.19.1/dist/contrib/auto-render.min.js",
        ]) {
            assert.ok(text.includes(suffix), `missing KaTeX 0.19.1 asset: ${suffix}`);
        }
        assert.ok(!text.includes("/npm/katex@0.13.0/"));
    } finally {
        site.cleanup();
    }
});

test("legacy KaTeX path overrides still select 0.13.0", () => {
    const site = buildSite({ config: readLegacyConfig(), overrides: ["[params]\nenableKaTeX = true\n"] });
    try {
        assert.ok(site.exists("posts/lab-post/index.html"));
        const text = site.text().replace(/\\\//g, "/");
        assert.ok(text.includes("/npm/katex@0.13.0/dist/katex.min.css"));
    } finally {
        site.cleanup();
    }
});
