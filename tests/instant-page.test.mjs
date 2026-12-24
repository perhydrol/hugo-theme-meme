import test from "node:test";
import assert from "node:assert/strict";
import { buildSite, readExampleConfig, readLegacyConfig } from "./lib/site.mjs";

test("instant.page 5.2.0 uses its shipped entry as a single module script", () => {
    const site = buildSite({ config: readExampleConfig("en") });
    try {
        const html = site.read("posts/lab-post/index.html");
        assert.match(
            html,
            /<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/instant\.page@5\.2\.0\/instantpage\.js" type="module" defer data-cfasync="false"><\/script>/,
        );
        assert.equal((html.match(/instant\.page@5\.2\.0\/instantpage\.js/g) ?? []).length, 1);
        assert.ok(!html.includes("instant.page@5.1.0"));
        assert.ok(!html.includes("instantpage.min.js"));
    } finally {
        site.cleanup();
    }
});

test("legacy instant.page path override keeps the old 5.1.0 entry", () => {
    const site = buildSite({ config: readLegacyConfig() });
    try {
        const html = site.read("posts/lab-post/index.html");
        assert.ok(html.includes("https://cdn.jsdelivr.net/npm/instant.page@5.1.0/instantpage.min.js"));
        assert.ok(html.includes('type="module"'));
    } finally {
        site.cleanup();
    }
});
