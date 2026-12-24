// Local browser regression tests. Uses playwright-core + a system Chrome/Chromium.
// Some tests load libraries from jsDelivr; others use packages extracted into tests/.cache.

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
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

const instantPageOverride = `[params]
mainSections = ["posts"]
enableInstantPage = true
enableMediumZoom = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableComments = false
enableCopy = false
enableKaTeX = false
enableMathJax = false
enableMermaid = false
enablePostShare = false
`;

const instantPageContent = `---
title: "instant.page Lab"
date: 2026-12-01
---
<a id="internal-link" href="/posts/target/">Internal link</a>

<a id="query-link" href="/posts/target/?prefetch=no">Query link</a>

<a id="external-link" href="https://example.org/external-target">External link</a>

<a id="touch-link" href="/posts/touch-target/">Touch link</a>
`;

const instantPagePages = {
    "posts/instant-page.md": instantPageContent,
    "posts/target.md": "---\ntitle: Target\n---\nTarget page.\n",
    "posts/touch-target.md": "---\ntitle: Touch Target\n---\nTouch target page.\n",
};

const require = createRequire(import.meta.url);
const jsQRPath = require.resolve("jsqr");

const qrcodeOverride = `[params]
mainSections = ["posts"]
enablePostShare = true
displayPostShare = true
postShareItems = ["qrcode"]
enableMediumZoom = false
enableInstantPage = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableComments = false
enableCopy = false
enableKaTeX = false
enableMathJax = false
enableMermaid = false
`;

const longQrSlug = `long-${"segment-".repeat(18)}end`;
const qrPages = {
    "posts/qr-normal.md": `---
title: "QR Normal"
date: 2026-12-01
url: "/posts/qr-normal/"
---
body
`,
    "posts/qr-chinese.md": `---
title: "QR Chinese"
date: 2026-12-01
url: "/posts/中文-路径/"
---
body
`,
    "posts/qr-long.md": `---
title: "QR Long"
date: 2026-12-01
url: "/posts/${longQrSlug}/"
---
body
`,
};

async function decodeQrInPage(page) {
    return page.evaluate(() => {
        const img = document.querySelector("#qrcode-img img");
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const context = canvas.getContext("2d");
        context.drawImage(img, 0, 0);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const result = window.jsQR(image.data, image.width, image.height);
        return {
            data: result?.data ?? null,
            canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href"),
            qrScript: document.querySelector('script[src*="qrcode-generator"]')?.getAttribute("src"),
        };
    });
}

test("qrcode-generator 2.0.4 decodes normal, Chinese-path and long URLs exactly", async () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [qrcodeOverride],
        content: qrPages,
    });
    const server = await serve(site.publicDir);
    try {
        const pageUrls = [
            "/posts/qr-normal/",
            "/posts/%E4%B8%AD%E6%96%87-%E8%B7%AF%E5%BE%84/",
            `/posts/${longQrSlug}/`,
        ];
        for (const pageUrl of pageUrls) {
            const session = await openPage(browser, server.origin + pageUrl);
            try {
                const { page, pageErrors } = session;
                await page.waitForFunction(
                    () => {
                        const img = document.querySelector("#qrcode-img img");
                        return Boolean(img && img.complete && img.naturalWidth > 0);
                    },
                    null,
                    { timeout: 15000 },
                );
                await page.addScriptTag({ path: jsQRPath });
                const decoded = await decodeQrInPage(page);
                assert.equal(decoded.qrScript, "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js");
                assert.ok(decoded.canonical, "page has a canonical URL");
                assert.equal(decoded.data, decoded.canonical, `QR for ${pageUrl} must match the page permalink`);
                assert.deepEqual(pageErrors, []);
            } finally {
                await session.context.close();
            }
        }

        // Query-string, percent-encoded and raw UTF-8 input through the loaded browser global.
        const queryUrl =
            "http://127.0.0.1:1314/posts/qr-normal/?a=1&b=two%20words&q=%E4%B8%AD%E6%96%87&raw=中文";
        const session = await openPage(browser, server.origin + pageUrls[0]);
        try {
            await session.page.waitForFunction(() => typeof window.qrcode === "function");
            await session.page.addScriptTag({ path: jsQRPath });
            const decodedQuery = await session.page.evaluate(async (url) => {
                const qr = qrcode(0, "L");
                qr.addData(url);
                qr.make();
                const img = new Image();
                img.src = qr.createDataURL();
                await img.decode();
                const canvas = document.createElement("canvas");
                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                const context = canvas.getContext("2d");
                context.drawImage(img, 0, 0);
                const image = context.getImageData(0, 0, canvas.width, canvas.height);
                return window.jsQR(image.data, image.width, image.height)?.data ?? null;
            }, queryUrl);
            assert.equal(decodedQuery, queryUrl);
            assert.deepEqual(session.pageErrors, []);
        } finally {
            await session.context.close();
        }
    } finally {
        await server.close();
        site.cleanup();
    }
});

test("instant.page 5.2.0 module preloads only eligible internal links", async () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [instantPageOverride],
        content: instantPagePages,
    });
    await withPage(site, "/posts/instant-page/", async (session, origin) => {
        const { page, pageErrors, requests } = session;
        await page.waitForTimeout(300);
        assert.deepEqual(pageErrors, []);

        const moduleScripts = await page.locator('script[type="module"][src*="instant.page"]').count();
        assert.equal(moduleScripts, 1);
        const moduleRequests = requests.filter((url) => url.includes("/instant.page@5.2.0/instantpage.js"));
        assert.equal(moduleRequests.length, 1);
        const supports = await page.evaluate(() =>
            document.createElement("link").relList.supports("prefetch"),
        );
        assert.ok(supports, "test browser should support prefetch");

        await page.hover("#internal-link");
        await page.waitForFunction(
            () =>
                [...document.querySelectorAll('link[rel="prefetch"]')].some((link) =>
                    link.href.endsWith("/posts/target/"),
                ),
            null,
            { timeout: 3000 },
        );
        await page.waitForTimeout(600);
        assert.ok(
            requests.includes(origin + "/posts/target/"),
            "hovering an internal link should trigger a prefetch request",
        );
        assert.ok(pageErrors.length === 0);

        // Hovering the same link twice must not add a duplicate prefetch link.
        await page.mouse.move(0, 0);
        await page.hover("#internal-link");
        await page.waitForTimeout(300);
        const internalPrefetchLinks = await page.evaluate(() =>
            [...document.querySelectorAll('link[rel="prefetch"]')].filter((link) =>
                link.href.endsWith("/posts/target/"),
            ).length,
        );
        assert.equal(internalPrefetchLinks, 1);

        await page.mouse.move(0, 0);
        await page.waitForTimeout(100);
        await page.hover("#query-link");
        await page.waitForTimeout(350);
        await page.hover("#external-link");
        await page.waitForTimeout(350);
        const eligiblePrefetches = await page.evaluate(() =>
            [...document.querySelectorAll('link[rel="prefetch"]')].map((link) => link.href),
        );
        assert.ok(!eligiblePrefetches.some((url) => url.includes("?prefetch=no")));
        assert.ok(!eligiblePrefetches.some((url) => url.includes("example.org")));
        assert.ok(!requests.some((url) => url.includes("?prefetch=no")));
        assert.ok(!requests.some((url) => url.includes("example.org/external-target")));

        await page.evaluate(() => {
            document.getElementById("touch-link").dispatchEvent(new Event("touchstart", { bubbles: true }));
        });
        await page.waitForFunction(
            () =>
                [...document.querySelectorAll('link[rel="prefetch"]')].some((link) =>
                    link.href.endsWith("/posts/touch-target/"),
                ),
            null,
            { timeout: 3000 },
        );
        await page.waitForTimeout(600);
        assert.ok(
            requests.includes(origin + "/posts/touch-target/"),
            "touchstart should trigger a prefetch request",
        );
        assert.deepEqual(pageErrors, []);
    });
});

test("disabling instant.page neither loads the script nor prefetches links", async () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [instantPageOverride.replace("enableInstantPage = true", "enableInstantPage = false")],
        content: instantPagePages,
    });
    await withPage(site, "/posts/instant-page/", async (session) => {
        const { page, requests, pageErrors } = session;
        assert.ok(!requests.some((url) => url.includes("instant.page@")));
        await page.hover("#internal-link");
        await page.waitForTimeout(350);
        const prefetchLinks = await page.locator('link[rel="prefetch"]').count();
        assert.equal(prefetchLinks, 0);
        assert.deepEqual(pageErrors, []);
        const html = site.read("posts/instant-page/index.html");
        assert.ok(!html.includes("instant.page@"));
    });
});
