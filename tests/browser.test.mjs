// Local browser regression tests. Uses playwright-core + a system Chrome/Chromium.
// Some tests load libraries from jsDelivr; others use packages extracted into tests/.cache.

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { buildSite, readExampleConfig } from "./lib/site.mjs";
import { ensurePackage } from "./lib/packages.mjs";
import { serve, launchBrowser, openPage } from "./browser.mjs";

let browser;
let browserPath;
before(async () => {
    const launched = await launchBrowser();
    browser = launched.browser;
    browserPath = launched.executablePath;
    console.log(`Browser: Chrome/Chromium at ${browserPath ?? "(Playwright bundled)"}`);
});
after(async () => {
    await browser?.close();
});

const disableOtherLibraries = `
enableMediumZoom = false
enableInstantPage = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableComments = false
enableCopy = false
enableMathJax = false
enableMermaid = false
`;

async function withPage(site, urlPath, fn) {
    const server = await serve(site.publicDir);
    let session;
    try {
        session = await openPage(browser, server.origin + urlPath);
        return await fn(session, server.origin);
    } finally {
        await session?.context.close();
        await server.close();
        site.cleanup();
    }
}

async function packageOrSkip(t, name, version) {
    try {
        return await ensurePackage(name, version);
    } catch (error) {
        t.skip(`could not cache ${name}@${version}: ${error.message}`);
        return null;
    }
}

const katexContent = `---
title: "KaTeX Lab"
date: 2026-12-01
---
Inline $E = mc^2$ end.

$$\\int_0^1 x^2 \\, dx = \\frac{1}{3}$$

Chemistry $\\ce{H2O}$.

Missing glyph $\\text{😀}$.

Broken $\\unknowncommand{x}$ then $a^2+b^2=c^2$.
`;

const katexConfigOverride = `[params]
mainSections = ["posts"]
enableKaTeX = true
enablePostShare = false
${disableOtherLibraries}
`;

async function assertKatexPage(session, page) {
    const { consoleMessages, pageErrors, failures, responses, requests } = session;
    await page.waitForFunction(
        () => typeof window.renderMathInElement === "function" && document.querySelectorAll(".katex").length >= 5,
        null,
        { timeout: 30000 },
    );
    await page.waitForTimeout(500);

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(failures, []);
    const badResponses = responses.filter((response) => response.status >= 400);
    assert.deepEqual(badResponses, [], "no KaTeX resource or font should return an error status");

    const info = await page.evaluate(() => ({
        katex: document.querySelectorAll(".katex").length,
        display: document.querySelectorAll(".katex-display").length,
        errors: document.querySelectorAll(".katex-error").length,
        version: window.katex?.version,
        annotations: [...document.querySelectorAll(".katex annotation")].map((node) => node.textContent),
        body: document.querySelector(".post-body")?.innerText ?? "",
    }));
    assert.equal(info.version, "0.19.1");
    assert.equal(info.katex, 5, "inline, display, chemistry, glyph and post-error formulas should render");
    assert.equal(info.display, 1);
    assert.equal(info.errors, 0);
    assert.ok(info.annotations.some((text) => text.includes("\\ce{H2O}")), "mhchem formula rendered");
    assert.ok(info.annotations.some((text) => text.includes("a^2+b^2=c^2")), "formula after error rendered");
    assert.match(info.body, /\$\\unknowncommand\{x\}\$/);

    assert.ok(
        consoleMessages.some((message) => message.text.includes("Failed to parse") && message.text.includes("unknowncommand")),
        "invalid input should be reported once by auto-render",
    );
    assert.ok(
        consoleMessages.some((message) => message.text.includes("symbolNotInFont")),
        "missing glyph should go through KaTeX strict warning mode, not break rendering",
    );

    const katexRequests = requests.filter(
        (url) => url.includes("katex") && /\.(?:js|css)(?:\?|$)/.test(url),
    );
    const fontResponses = responses.filter((response) => /\/fonts\/KaTeX_[^/]+\.woff2$/.test(response.url));
    assert.ok(fontResponses.length >= 2, "KaTeX fonts should be requested");
    assert.ok(fontResponses.every((response) => response.status === 200));

    return { info, katexRequests, fontResponses, consoleMessages };
}

test("KaTeX 0.19.1 works from the CDN with core, fonts, mhchem and auto-render in order", async () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [katexConfigOverride],
        content: { "posts/katex.md": katexContent },
    });
    await withPage(site, "/posts/katex/", async (session) => {
        const { katexRequests, fontResponses } = await assertKatexPage(session, session.page);
        const jsRequests = katexRequests.filter((url) => url.includes("katex@0.19.1"));
        for (const suffix of [
            "/dist/katex.min.js",
            "/dist/contrib/mhchem.min.js",
            "/dist/contrib/auto-render.min.js",
        ]) {
            assert.ok(jsRequests.some((url) => url.endsWith(suffix)), `missing KaTeX request: ${suffix}`);
        }
        const core = katexRequests.findIndex((url) => url.endsWith("/dist/katex.min.js"));
        const mhchem = katexRequests.findIndex((url) => url.endsWith("/dist/contrib/mhchem.min.js"));
        const autoRender = katexRequests.findIndex((url) => url.endsWith("/dist/contrib/auto-render.min.js"));
        assert.ok(core >= 0 && core < mhchem && mhchem < autoRender, "KaTeX scripts load in dependency order");
        assert.ok(fontResponses.every((response) => response.url.includes("/katex@0.19.1/dist/fonts/")));
    });
});

test("KaTeX 0.19.1 loads fonts relative to a locally served stylesheet", async (t) => {
    const katexDir = await packageOrSkip(t, "katex", "0.19.1");
    if (!katexDir) return;
    const overrides = [
        katexConfigOverride,
        `
[params.lib]
host = "/"
[params.lib.path]
katex = "vendor/katex/katex.min.js"
katex_css = "vendor/katex/katex.min.css"
katex_mhchem = "vendor/katex/contrib/mhchem.min.js"
katex_auto_render = "vendor/katex/contrib/auto-render.min.js"
`,
    ];
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides,
        content: { "posts/katex.md": katexContent },
        staticDirs: { "vendor/katex": path.join(katexDir, "dist") },
    });
    await withPage(site, "/posts/katex/", async (session, origin) => {
        const { katexRequests, fontResponses } = await assertKatexPage(session, session.page);
        assert.ok(katexRequests.every((url) => url.startsWith(origin + "/vendor/katex/")));
        assert.ok(fontResponses.every((response) => response.url.startsWith(origin + "/vendor/katex/fonts/")));
        assert.ok(katexRequests.some((url) => url.endsWith("/vendor/katex/katex.min.css")));
        assert.ok(!katexRequests.some((url) => url.includes("jsdelivr")));
    });
});
