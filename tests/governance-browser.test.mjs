import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { buildSite, readExampleConfig } from "./lib/site.mjs";
import { ensurePackage } from "./lib/packages.mjs";
import { launchBrowser, openPage, serve } from "./browser.mjs";

let browser;

before(async () => {
  const launched = await launchBrowser();
  browser = launched.browser;
});
after(async () => {
  await browser?.close();
});

async function withPage(site, urlPath, fn, options = {}) {
  const { server: serverOptions, ...pageOptions } = options;
  const server = await serve(site.publicDir, serverOptions);
  let session;
  try {
    session = await openPage(browser, server.origin + urlPath, {
      blockFonts: true,
      ...pageOptions,
    });
    return await fn(session, server, site);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
}

const quietFeatures = `[params]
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
enableInstantPage = false
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
fontsLink = ""
`;

const giscusStub = `window.__giscusLoads = (window.__giscusLoads || 0) + 1;`;

test("Gitalk produces no requests or containers while other comment providers work", async () => {
  const secret = "FAKE_BROWSER_SECRET_NEVER_REQUEST";
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableComments = true
autoLoadComments = true
enableGitalk = true
gitalkClientID = "fake-client"
gitalkClientSecret = "${secret}"
enableGiscus = true
giscusRepo = "owner/repo"
giscusRepoId = "repo-id"
giscusCategory = "General"
giscusCategoryId = "category-id"
giscusLang = "en"
[params.lib]
host = "/"
[params.lib.path]
giscus = "/vendor/giscus.js"
`,
    ],
    staticFiles: { "vendor/giscus.js": giscusStub },
  });
  await withPage(site, "/posts/lab-post/", async ({ page, pageErrors, requests }) => {
    await page.waitForFunction(() => window.__giscusLoads === 1);
    await page.waitForTimeout(120);
    assert.equal(await page.locator("#gitalk-container").count(), 0);
    assert.ok(!requests.some((url) => /gitalk/i.test(url)));
    assert.ok(!requests.some((url) => url.includes(secret)));
    assert.equal(
      await page.evaluate(() =>
        document.body.innerHTML.includes("FAKE_BROWSER_SECRET_NEVER_REQUEST"),
      ),
      false,
    );
    assert.deepEqual(pageErrors, []);
  });
});

test("comment loading is deferred until trigger, reports failure, and retries only failed work", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      `[params]
mainSections = ["posts"]
enableComments = true
autoLoadComments = false
enableGiscus = true
giscusRepo = "owner/repo"
giscusRepoId = "repo-id"
giscusCategory = "General"
giscusCategoryId = "category-id"
giscusLang = "en"
[params.lib]
host = "/"
[params.lib.path]
giscus = "/vendor/giscus.js"
`,
    ],
  });
  const server = await serve(site.publicDir);
  let attempts = 0;
  let session;
  try {
    session = await openPage(browser, server.origin + "/posts/lab-post/", {
      routes: [
        {
          pattern: `${server.origin}/vendor/giscus.js`,
          handler: (route) => {
            attempts += 1;
            if (attempts === 1) {
              return route.fulfill({ status: 404, body: "not found" });
            }
            return route.fulfill({
              status: 200,
              headers: { "content-type": "text/javascript; charset=utf-8" },
              body: giscusStub,
            });
          },
        },
      ],
    });
    const { page, pageErrors, requests } = session;
    await page.waitForTimeout(250);
    assert.equal(attempts, 0, "manual mode must not request the provider before click");
    assert.equal(requests.filter((url) => url.endsWith("/vendor/giscus.js")).length, 0);
    assert.equal(await page.locator("#comments-status").isHidden(), true);

    await page.locator("#load-comments").click();
    await page.waitForFunction(
      () => document.getElementById("comments-status")?.textContent.includes("could not be loaded"),
      null,
      { timeout: 5000 },
    );
    assert.equal(attempts, 1);
    assert.equal(await page.locator(".third-party-retry").isVisible(), true);
    assert.match(await page.locator("#comments-status").textContent(), /could not be loaded/);
    assert.equal(await page.evaluate(() => window.__giscusLoads ?? 0), 0);

    await page.locator(".third-party-retry").click();
    await page.waitForFunction(() => window.__giscusLoads === 1, null, { timeout: 5000 });
    await page.waitForTimeout(120);
    assert.equal(attempts, 2);
    assert.equal(await page.locator("#comments-status").isHidden(), true);
    assert.equal(
      await page.locator("#load-comments").evaluate((element) => element.style.display),
      "none",
    );
    assert.equal(await page.locator("script[src='/vendor/giscus.js']").count(), 1);
    assert.deepEqual(pageErrors, []);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
});

test("lazy stats and ads make no connection before click and retry only failed services", async () => {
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
  const counts = { ga: 0, yandex: 0, busuanzi: 0, ads: 0 };
  const routes = [
    {
      pattern: "https://www.googletagmanager.com/gtag/js**",
      handler: (route) => {
        counts.ga += 1;
        return route.fulfill({
          status: 200,
          headers: { "content-type": "text/javascript; charset=utf-8" },
          body: "window.__gaStub = (window.__gaStub || 0) + 1;",
        });
      },
    },
    {
      pattern: "https://mc.yandex.ru/metrika/tag.js**",
      handler: (route) => {
        counts.yandex += 1;
        if (counts.yandex === 1) {
          return route.fulfill({ status: 404, body: "missing" });
        }
        return route.fulfill({
          status: 200,
          headers: { "content-type": "text/javascript; charset=utf-8" },
          body: "window.__yandexStub = (window.__yandexStub || 0) + 1;",
        });
      },
    },
    {
      pattern: "https://busuanzi.ibruce.info/**",
      handler: (route) => {
        counts.busuanzi += 1;
        return route.fulfill({
          status: 200,
          headers: { "content-type": "text/javascript; charset=utf-8" },
          body: "window.__busuanziStub = (window.__busuanziStub || 0) + 1;",
        });
      },
    },
    {
      pattern: "https://pagead2.googlesyndication.com/**",
      handler: (route) => {
        counts.ads += 1;
        return route.fulfill({
          status: 200,
          headers: { "content-type": "text/javascript; charset=utf-8" },
          body: "window.__adsStub = (window.__adsStub || 0) + 1;",
        });
      },
    },
  ];
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors, requests }) => {
      await page.waitForTimeout(300);
      assert.deepEqual(counts, { ga: 0, yandex: 0, busuanzi: 0, ads: 0 });
      assert.ok(
        !requests.some((url) => /googletagmanager|mc\.yandex|busuanzi|pagead2/.test(url)),
        "no service domain may be contacted before the trigger",
      );
      assert.equal(await page.locator("#third-party-load-button").isVisible(), true);
      assert.equal(await page.locator("#third-party-status").isHidden(), true);

      await page.locator("#third-party-load-button").click();
      await page.waitForFunction(
        () =>
          document
            .getElementById("third-party-status")
            ?.textContent.includes("could not be loaded"),
        null,
        { timeout: 5000 },
      );
      assert.equal(counts.ga, 1);
      assert.equal(counts.yandex, 1);
      assert.equal(counts.busuanzi, 1);
      assert.equal(counts.ads, 1);
      assert.equal(await page.evaluate(() => window.__gaStub), 1);
      assert.equal(await page.evaluate(() => window.__busuanziStub), 1);
      assert.equal(await page.evaluate(() => window.__adsStub), 1);
      assert.equal(await page.evaluate(() => window.__yandexStub ?? 0), 0);
      assert.equal(await page.locator(".third-party-retry").isVisible(), true);
      const beforeRetry = await page.evaluate(() => ({
        configs: (window.dataLayer ?? []).filter(
          (entry) => Array.isArray(entry) && entry[0] === "config",
        ).length,
        ymInits: window.ym?.a?.length ?? 0,
        adsEntries: (window.adsbygoogle ?? []).length,
      }));
      assert.equal(beforeRetry.configs, 1);
      assert.equal(beforeRetry.ymInits, 1);
      assert.ok(beforeRetry.adsEntries >= 1);

      await page.locator(".third-party-retry").click();
      await page.waitForFunction(
        () => document.getElementById("third-party-load-button")?.hidden === true,
        null,
        { timeout: 5000 },
      );
      await page.waitForTimeout(100);
      assert.equal(counts.ga, 1, "successful GA must not load twice");
      assert.equal(counts.yandex, 2, "failed Yandex service must retry once");
      assert.equal(counts.busuanzi, 1);
      assert.equal(counts.ads, 1);
      assert.equal(await page.evaluate(() => window.__yandexStub), 1);
      assert.equal(await page.locator("#third-party-status").isHidden(), true);
      const afterRetry = await page.evaluate(() => ({
        configs: (window.dataLayer ?? []).filter(
          (entry) => Array.isArray(entry) && entry[0] === "config",
        ).length,
        ymInits: window.ym?.a?.length ?? 0,
        adsEntries: (window.adsbygoogle ?? []).length,
      }));
      assert.equal(afterRetry.configs, 1, "grant config must initialize once");
      assert.equal(afterRetry.ymInits, 1, "Yandex init must initialize once");
      assert.equal(afterRetry.adsEntries, beforeRetry.adsEntries);
      assert.deepEqual(pageErrors, []);
    },
    { routes },
  );
});

async function buildSameOriginSite(extraOverride = "") {
  const katexDir = await ensurePackage("katex", "0.19.1");
  const lunrDir = await ensurePackage("lunr", "2.3.9");
  const clipboardDir = await ensurePackage("clipboard-polyfill", "2.8.6");
  return buildSite({
    config: readExampleConfig("same-origin"),
    overrides: extraOverride ? [extraOverride] : [],
    content: {
      "posts/local.md": `---
title: "Local 中文"
date: 2026-12-01
---
Local math $E = mc^2$ and chemistry $\\ce{H2O}$ — with an ellipsis… and local text.

localonlysearch keyword for offline search.

\`\`\`js
const localValue = "copy me";
\`\`\`
`,
    },
    staticDirs: {
      "vendor/katex": path.join(katexDir, "dist"),
    },
    staticFiles: {
      "vendor/lunr/lunr.min.js": fs.readFileSync(path.join(lunrDir, "lunr.min.js"), "utf8"),
      "vendor/clipboard-polyfill/clipboard-polyfill.js": fs.readFileSync(
        path.join(clipboardDir, "dist", "clipboard-polyfill.js"),
        "utf8",
      ),
    },
  });
}

test("same-origin site loads and interacts with zero external request attempts", async () => {
  const site = await buildSameOriginSite();
  const server = await serve(site.publicDir);
  const externalAttempts = [];
  let session;
  try {
    session = await openPage(browser, server.origin + "/posts/local/", {
      routes: [
        {
          pattern: "**/*",
          handler: (route) => {
            const url = route.request().url();
            if (
              url.startsWith(server.origin) ||
              url.startsWith("data:") ||
              url.startsWith("blob:")
            ) {
              return route.continue();
            }
            externalAttempts.push(url);
            return route.abort();
          },
        },
      ],
    });
    const { page, pageErrors, consoleMessages, responses, requests } = session;
    await page.waitForFunction(() => document.querySelectorAll(".katex").length >= 2, null, {
      timeout: 30000,
    });
    await page.waitForTimeout(200);
    assert.deepEqual(externalAttempts, []);
    assert.deepEqual(pageErrors, []);
    assert.ok(
      requests.some((url) => url.includes("/vendor/katex/fonts/")),
      "local KaTeX fonts should be requested from the site origin",
    );
    assert.ok(
      requests.some((url) => url.endsWith("/fonts/glyph-correction.woff2")),
      "CSS-referenced local WOFF2 should be requested",
    );
    assert.deepEqual(
      responses.filter((response) => response.status >= 400),
      [],
      "same-origin cold load must not have missing local assets",
    );
    assert.ok(!consoleMessages.some((message) => /Could not initialize/.test(message.text)));

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(100);
    await page.locator("#theme-switcher").click();
    await page.waitForTimeout(80);
    assert.ok(
      ["dark", "system", "light"].includes(
        await page.evaluate(() => document.documentElement.getAttribute("data-theme")),
      ),
    );

    assert.ok((await page.locator(".copy-button").count()) > 0);
    await page
      .locator(".copy-button")
      .first()
      .evaluate((element) => element.click());
    await page.waitForTimeout(150);
    assert.equal(await page.locator(".post-share").count(), 1);
    const shareHref = await page.locator(".post-share .share-item.mastodon a").getAttribute("href");
    assert.match(shareHref, /^\/fedishare\.html#/);
    assert.equal(await page.locator(".post-share .share-item.fediverse a").count(), 1);

    await page.locator("#search-input").focus();
    await page.fill("#search-input", "localonlysearch");
    await page.press("#search-input", "Enter");
    await page.waitForFunction(
      () => document.querySelectorAll(".summary-title-link").length >= 1,
      null,
      { timeout: 15000 },
    );
    assert.ok((await page.locator(".summary-title-link").first().textContent()).includes("Local"));
    await page.waitForTimeout(150);
    assert.deepEqual(externalAttempts, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
});

test("same-origin with Service Worker serves a second visit without external attempts", async () => {
  const site = await buildSameOriginSite("[params]\nenableServiceWorker = true\n");
  const server = await serve(site.publicDir);
  const externalAttempts = [];
  let session;
  try {
    session = await openPage(browser, server.origin + "/posts/local/", {
      routes: [
        {
          pattern: "**/*",
          handler: (route) => {
            const url = route.request().url();
            if (
              url.startsWith(server.origin) ||
              url.startsWith("data:") ||
              url.startsWith("blob:")
            ) {
              return route.continue();
            }
            externalAttempts.push(url);
            return route.abort();
          },
        },
      ],
    });
    const { page, pageErrors } = session;
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => navigator.serviceWorker.controller.scriptURL),
      `${server.origin}/sw.js`,
    );
    assert.ok((await page.locator("h1.post-title").textContent()).includes("Local"));
    assert.ok((await page.locator(".katex").count()) >= 2);
    assert.deepEqual(externalAttempts, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
});

function sri384(body) {
  return `sha384-${crypto.createHash("sha384").update(body, "utf8").digest("base64")}`;
}

const mermaidStub = `window.__mermaidStubLoaded = (window.__mermaidStubLoaded || 0) + 1;
window.mermaid = {
  initialize() { window.__mermaidInit = (window.__mermaidInit || 0) + 1; },
  init() { window.__mermaidRun = (window.__mermaidRun || 0) + 1; },
};`;
const mediumZoomStub = `window.__mediumZoomStubLoaded = (window.__mediumZoomStubLoaded || 0) + 1;
window.mediumZoom = function (images) {
  window.__mediumZoomCalls = (window.__mediumZoomCalls || 0) + 1;
  window.__mediumZoomImages = images.length;
};`;

function integritySite({ mermaidIntegrity, zoomIntegrity, host = "https://cdn.example.test" }) {
  return buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quietFeatures,
      `[params]
enableMermaid = true
enableMediumZoom = true
enableThirdPartySRI = true
[params.lib]
host = "${host}"
[params.lib.integrity]
mermaid = "${mermaidIntegrity}"
medium_zoom = "${zoomIntegrity}"
`,
    ],
    content: {
      "posts/sri.md": `---
title: "SRI Lab"
date: 2026-12-01
---
Readable body text stays visible.

![Sample](/images/sample.png)

\`\`\`mermaid
graph TD
  A["SRI 中文"] --> B
\`\`\`
`,
    },
    staticFiles: { "images/sample.png": "not-a-real-png-but-present" },
  });
}

test("third-party SRI loads cross-origin anonymous scripts with valid digests", async () => {
  const site = integritySite({
    mermaidIntegrity: sri384(mermaidStub),
    zoomIntegrity: sri384(mediumZoomStub),
  });
  const requests = {};
  const routes = [
    {
      pattern: "https://cdn.example.test/npm/mermaid@9.4.3/dist/mermaid.min.js",
      handler: async (route) => {
        requests.mermaid = await route.request().allHeaders();
        return route.fulfill({
          status: 200,
          headers: {
            "content-type": "text/javascript; charset=utf-8",
            "access-control-allow-origin": "*",
          },
          body: mermaidStub,
        });
      },
    },
    {
      pattern: "https://cdn.example.test/npm/medium-zoom@1.1.2/dist/medium-zoom.min.js",
      handler: async (route) => {
        requests.zoom = await route.request().allHeaders();
        return route.fulfill({
          status: 200,
          headers: {
            "content-type": "text/javascript; charset=utf-8",
            "access-control-allow-origin": "*",
          },
          body: mediumZoomStub,
        });
      },
    },
  ];
  await withPage(
    site,
    "/posts/sri/",
    async ({ page, pageErrors, consoleMessages }) => {
      await page.waitForFunction(
        () => window.__mermaidStubLoaded === 1 && window.__mediumZoomStubLoaded === 1,
        null,
        { timeout: 10000 },
      );
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => window.__mermaidInit), 1);
      assert.equal(await page.evaluate(() => window.__mediumZoomCalls), 1);
      assert.equal(await page.evaluate(() => window.__mediumZoomImages), 1);
      const origin = new URL(page.url()).origin;
      for (const headers of Object.values(requests)) {
        assert.equal(headers.origin, origin, "cross-origin request must carry Origin");
        assert.notEqual(headers.referer, undefined);
      }
      const dynamicIntegrity = await page.evaluate(() => {
        const script = document.querySelector('script[src*="medium-zoom"]');
        return script ? { integrity: script.integrity, crossOrigin: script.crossOrigin } : null;
      });
      assert.deepEqual(dynamicIntegrity, {
        integrity: sri384(mediumZoomStub),
        crossOrigin: "anonymous",
      });
      const html = fs.readFileSync(path.join(site.publicDir, "posts/sri/index.html"), "utf8");
      assert.match(html, /integrity="sha384-/);
      assert.match(html, /crossorigin="anonymous"/);
      assert.deepEqual(
        consoleMessages.filter((message) => message.type === "error"),
        [],
      );
      assert.deepEqual(pageErrors, []);
    },
    { routes },
  );
});

test("third-party SRI rejects wrong digests and missing CORS without bypassing checks", async () => {
  const wrongDigest = sri384("different content");
  const site = integritySite({
    mermaidIntegrity: wrongDigest,
    zoomIntegrity: wrongDigest,
  });
  const counts = { mermaid: 0, zoom: 0 };
  await withPage(
    site,
    "/posts/sri/",
    async ({ page, pageErrors, consoleMessages }) => {
      await page.waitForTimeout(700);
      assert.equal(counts.mermaid, 1);
      assert.equal(counts.zoom, 1);
      assert.equal(await page.evaluate(() => window.__mermaidStubLoaded ?? 0), 0);
      assert.equal(await page.evaluate(() => window.__mediumZoomStubLoaded ?? 0), 0);
      assert.ok(
        consoleMessages.some((message) => /integrity|digest/i.test(message.text)),
        JSON.stringify(consoleMessages),
      );
      assert.ok(
        consoleMessages.some((message) =>
          message.text.includes("Could not initialize medium-zoom"),
        ),
      );
      assert.equal(await page.locator('script[src*="medium-zoom"]').count(), 0);
      assert.ok((await page.locator(".post-body").textContent()).includes("Readable body"));
      assert.deepEqual(pageErrors, []);
    },
    {
      routes: [
        {
          pattern: "https://cdn.example.test/**",
          handler: (route) => {
            const url = route.request().url();
            if (url.includes("mermaid")) {
              counts.mermaid += 1;
              return route.fulfill({
                status: 200,
                headers: {
                  "content-type": "text/javascript; charset=utf-8",
                  "access-control-allow-origin": "*",
                },
                body: mermaidStub,
              });
            }
            counts.zoom += 1;
            return route.fulfill({
              status: 200,
              headers: {
                "content-type": "text/javascript; charset=utf-8",
                "access-control-allow-origin": "*",
              },
              body: mediumZoomStub,
            });
          },
        },
      ],
    },
  );

  const corsAssets = new Map([
    ["/npm/mermaid@9.4.3/dist/mermaid.min.js", mermaidStub],
    ["/npm/medium-zoom@1.1.2/dist/medium-zoom.min.js", mediumZoomStub],
  ]);
  const corsCounts = { requests: 0 };
  const corsServer = http.createServer((request, response) => {
    corsCounts.requests += 1;
    const body = corsAssets.get(request.url ?? "");
    if (body === undefined) {
      response.writeHead(404).end("missing");
      return;
    }
    response.writeHead(200, {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(body);
  });
  await new Promise((resolve) => corsServer.listen(0, "127.0.0.1", resolve));
  try {
    const port = corsServer.address().port;
    const corsSite = integritySite({
      mermaidIntegrity: sri384(mermaidStub),
      zoomIntegrity: sri384(mediumZoomStub),
      host: `http://127.0.0.1:${port}`,
    });
    await withPage(corsSite, "/posts/sri/", async ({ page, pageErrors, consoleMessages }) => {
      await page.waitForTimeout(700);
      assert.ok(corsCounts.requests >= 2, "resource server should receive the requests");
      assert.equal(await page.evaluate(() => window.__mermaidStubLoaded ?? 0), 0);
      assert.equal(await page.evaluate(() => window.__mediumZoomStubLoaded ?? 0), 0);
      assert.ok(
        consoleMessages.some(
          (message) =>
            message.type === "error" ||
            /CORS|Access-Control|Could not initialize medium-zoom/i.test(message.text),
        ),
        JSON.stringify(consoleMessages),
      );
      assert.ok(
        consoleMessages.some((message) =>
          message.text.includes("Could not initialize medium-zoom"),
        ),
      );
      assert.equal(await page.locator('script[src*="medium-zoom"]').count(), 0);
      assert.deepEqual(pageErrors, []);
    });
  } finally {
    await new Promise((resolve) => corsServer.close(resolve));
  }
});

test("special-character titles, search results and Mermaid source stay text, not HTML", async () => {
  const specialTitle = `He said "hi" <img src=x onerror="window.__titleXss=1"> & 中文`;
  const lunrDir = await ensurePackage("lunr", "2.3.9");
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quietFeatures,
      `[params]
enableLunrSearch = true
enableMermaid = true
[params.lib]
host = "/"
[params.lib.path]
lunr = "vendor/lunr/lunr.min.js"
mermaid = "vendor/mermaid-empty.js"
`,
    ],
    content: {
      "posts/special.md": `---
title: ${JSON.stringify(specialTitle)}
date: 2026-12-01
---
needle word for search.

\`\`\`mermaid
graph TD
  A["<img src=x onerror='window.__mermaidXss=1'> & 中文"] --> B
\`\`\`
`,
    },
    staticFiles: {
      "vendor/lunr/lunr.min.js": fs.readFileSync(path.join(lunrDir, "lunr.min.js"), "utf8"),
      "vendor/mermaid-empty.js": "// intentionally leaves window.mermaid undefined\n",
    },
  });
  await withPage(site, "/posts/special/", async ({ page, pageErrors }) => {
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__titleXss ?? 0), 0);
    assert.equal(await page.evaluate(() => window.__mermaidXss ?? 0), 0);
    const info = await page.evaluate(() => {
      const heading = document.querySelector(".post-title");
      const diagram = document.querySelector(".mermaid");
      return {
        title: document.title,
        headingText: heading?.textContent ?? "",
        headingImages: heading?.querySelectorAll("img").length ?? 0,
        diagramText: diagram?.textContent ?? "",
        diagramSource: diagram?.getAttribute("data-graph") ?? "",
        diagramImages: diagram?.querySelectorAll("img").length ?? 0,
      };
    });
    assert.ok(info.title.includes("中文"));
    assert.equal(info.headingImages, 0);
    assert.ok(info.headingText.includes("中文"));
    assert.ok(info.headingText.includes("<img"));
    assert.equal(info.diagramImages, 0);
    assert.equal(info.diagramSource, info.diagramText);
    assert.ok(info.diagramText.includes("<img"));
    assert.ok(info.diagramText.includes("中文"));

    await page.locator("#search-input").focus();
    await page.fill("#search-input", "needle");
    await page.press("#search-input", "Enter");
    await page.waitForFunction(
      () => document.querySelectorAll(".summary-title-link").length === 1,
      null,
      { timeout: 15000 },
    );
    const result = await page.evaluate(() => {
      const link = document.querySelector(".summary-title-link");
      return {
        text: link?.textContent ?? "",
        html: link?.innerHTML ?? "",
        images: link?.querySelectorAll("img").length ?? 0,
        xss: window.__titleXss ?? 0,
      };
    });
    assert.equal(result.images, 0);
    assert.equal(result.xss, 0);
    assert.ok(result.text.includes("中文"));
    assert.ok(result.text.includes("<img"));
    assert.ok(result.html.includes("&lt;img"));

    const query = `"><img src=x onerror="window.__searchXss=1"> & 中文`;
    await page.locator("#search-input").focus();
    await page.fill("#search-input", query);
    await page.press("#search-input", "Enter");
    await page.waitForFunction(
      () => document.querySelector("#search-results")?.textContent.includes("中文"),
      null,
      { timeout: 5000 },
    );
    const searchInfo = await page.evaluate(() => ({
      xss: window.__searchXss ?? 0,
      images: document.querySelectorAll("#search-results img").length,
      heading: document.querySelector("#search-results")?.textContent ?? "",
    }));
    assert.equal(searchInfo.xss, 0);
    assert.equal(searchInfo.images, 0);
    assert.ok(searchInfo.heading.includes("<img"));
    assert.deepEqual(pageErrors, []);
  });
});

test("enforced same-origin CSP allows theme, search, math and theme switching", async () => {
  const site = await buildSameOriginSite();
  const csp =
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
  await withPage(
    site,
    "/posts/local/",
    async ({ page, pageErrors, consoleMessages }) => {
      await page.waitForFunction(() => document.querySelectorAll(".katex").length >= 2, null, {
        timeout: 30000,
      });
      await page.locator("#theme-switcher").click();
      await page.waitForTimeout(80);
      await page.locator("#search-input").focus();
      await page.fill("#search-input", "localonlysearch");
      await page.press("#search-input", "Enter");
      await page.waitForFunction(
        () => document.querySelectorAll(".summary-title-link").length >= 1,
        null,
        { timeout: 15000 },
      );
      const cspViolations = consoleMessages.filter((message) =>
        /Content Security Policy|Refused to/i.test(message.text),
      );
      assert.deepEqual(cspViolations, []);
      assert.deepEqual(pageErrors, []);
    },
    { server: { headers: { "Content-Security-Policy": csp } } },
  );
});

test("real MathJax 4 renders inline, display, AMS, mhchem and long formulas from local files", async () => {
  const mathjaxDir = await ensurePackage("mathjax", "4.1.3");
  const newcmFontDir = await ensurePackage("@mathjax/mathjax-newcm-font", "4.1.3");
  const mhchemFontDir = await ensurePackage("@mathjax/mathjax-mhchem-font-extension", "4.1.3");
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quietFeatures,
      `[params]
enableMathJax = true
disableMathJaxMenu = true
[params.lib]
host = "/"
[params.lib.path]
mathjax = "vendor/mathjax/tex-mml-chtml.js"
`,
    ],
    content: {
      "posts/math.md": `---
title: "MathJax 4 Lab"
date: 2026-12-01
---
Inline $E = mc^2$ and chemistry $\\ce{H2O}$.

$$\\int_0^1 x^2 \\, dx = \\frac{1}{3}$$

\\begin{align}
a &= b + c \\\\
d &= e + f \\tag{4}
\\end{align}

$\\sum_{i=1}^{100} i = \\frac{100 \\cdot 101}{2} = 5050$
`,
    },
    staticDirs: {
      "vendor/mathjax": mathjaxDir,
      "vendor/mathjax/fonts/mathjax-newcm-font": newcmFontDir,
      "vendor/mathjax/fonts/mathjax-mhchem-font-extension": mhchemFontDir,
    },
  });
  await withPage(site, "/posts/math/", async ({ page, pageErrors, responses, requests }) => {
    await page.waitForFunction(
      () =>
        document.querySelectorAll("mjx-container").length >= 4 &&
        document.body.innerText.includes("5050"),
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => ({
      version: window.MathJax?.version ?? null,
      containers: document.querySelectorAll("mjx-container").length,
      latex: [...document.querySelectorAll("mjx-container [data-latex]")].map(
        (node) => node.getAttribute("data-latex") ?? "",
      ),
      errors: document.querySelectorAll("mjx-merror, [data-mjx-error]").length,
      menuAction: window.MathJax?.config?.options?.renderActions?.addMenu ?? null,
      text: document.querySelector(".post-body")?.textContent ?? "",
    }));
    assert.match(String(info.version), /^4\./);
    assert.equal(info.errors, 0, JSON.stringify(info));
    assert.ok(
      info.latex.some((value) => value.includes("\\ce{H2O}")),
      JSON.stringify(info),
    );
    assert.ok(
      info.latex.some((value) => value.includes("\\tag{4}")),
      JSON.stringify(info),
    );
    assert.ok(info.text.includes("5050"));
    assert.deepEqual(info.menuAction, [0, "", ""]);
    assert.ok(
      requests.every((url) => url.startsWith("http://127.0.0.1:") || url.startsWith("data:")),
      "offline MathJax deployment must stay on the local origin: " + JSON.stringify(requests),
    );
    assert.deepEqual(
      responses.filter((response) => response.status >= 400),
      [],
    );
    assert.ok(!requests.some((url) => url.includes("cdn.jsdelivr.net")));
    assert.ok(
      requests.some((url) => url.includes("/vendor/mathjax/fonts/mathjax-newcm-font/")),
      "MathJax 4 fonts should load from the local origin",
    );
    assert.ok(
      requests.some((url) => url.includes("/vendor/mathjax/fonts/mathjax-mhchem-font-extension/")),
      "MathJax mhchem font extension should load from the local origin",
    );
    assert.deepEqual(pageErrors, []);
  });
});

test("real MathJax 4 without local font packages reports failure and keeps raw TeX", async () => {
  const mathjaxDir = await ensurePackage("mathjax", "4.1.3");
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quietFeatures,
      `[params]
enableMathJax = true
[params.lib]
host = "/"
[params.lib.path]
mathjax = "vendor/mathjax/tex-mml-chtml.js"
`,
    ],
    content: {
      "posts/math-missing.md": `---
title: "MathJax Missing Fonts"
date: 2026-12-01
---
Chemistry $\\ce{H2O}$ and inline $E = mc^2$.
`,
    },
    staticDirs: { "vendor/mathjax": mathjaxDir },
  });
  await withPage(
    site,
    "/posts/math-missing/",
    async ({ page, pageErrors, consoleMessages, requests }) => {
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("mjx-container")].length === 0 &&
          document.body.textContent?.includes("\\ce{H2O}") === true,
        null,
        { timeout: 10000 },
      );
      await page.waitForTimeout(500);
      const info = await page.evaluate(() => ({
        text: document.querySelector(".post-body")?.textContent ?? "",
        containers: document.querySelectorAll("mjx-container").length,
      }));
      assert.equal(info.containers, 0);
      assert.ok(info.text.includes("\\ce{H2O}"));
      assert.ok(info.text.includes("$E = mc^2$"));
      assert.ok(
        consoleMessages.some(
          (message) =>
            message.type === "error" &&
            /Could not initialize MathJax|Can't load .*mathjax-mhchem-font-extension/.test(
              message.text,
            ),
        ),
        JSON.stringify(consoleMessages),
      );
      assert.ok(
        requests.every((url) => url.startsWith("http://127.0.0.1:") || url.startsWith("data:")),
        "missing local fonts must not fall back to a public CDN",
      );
      assert.deepEqual(pageErrors, []);
    },
  );
});

test("real Mermaid 9.4.3 renders multiple diagrams, preserves source and redraws on theme switch", async () => {
  const mermaidDir = await ensurePackage("mermaid", "9.4.3");
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quietFeatures,
      `[params]
enableMermaid = true
enableDarkMode = true
defaultTheme = "light"
overrideSystemPreferences = false
mermaidTheme = "default"
mermaidThemeDark = "dark"
[params.lib]
host = "/"
[params.lib.path]
mermaid = "vendor/mermaid/mermaid.min.js"
`,
    ],
    content: {
      "posts/diagrams.md": `---
title: "Mermaid 9 Lab"
date: 2026-12-01
---
\`\`\`mermaid
graph TD
  A["Quote hi & 中文"] --> B
\`\`\`

\`\`\`mermaid
sequenceDiagram
  Alice->>Bob: Hello
\`\`\`
`,
    },
    staticDirs: { "vendor/mermaid": path.join(mermaidDir, "dist") },
  });
  await withPage(site, "/posts/diagrams/", async ({ page, pageErrors }) => {
    await page.waitForFunction(() => document.querySelectorAll(".mermaid svg").length >= 2, null, {
      timeout: 30000,
    });
    const before = await page.evaluate(() => ({
      diagrams: document.querySelectorAll(".mermaid").length,
      firstGraph: document.querySelector(".mermaid")?.getAttribute("data-graph") ?? "",
      firstText: document.querySelector(".mermaid")?.textContent ?? "",
      svgCount: document.querySelectorAll(".mermaid svg").length,
      theme: document.documentElement.getAttribute("data-theme"),
    }));
    assert.equal(before.diagrams, 2);
    assert.ok(before.firstGraph.includes("中文"));
    assert.ok(before.firstGraph.includes("Quote hi & 中文"), JSON.stringify(before));
    assert.equal(before.svgCount, 2);
    assert.ok(!before.firstText.includes("Syntax error in graph"));
    assert.equal(before.theme, "light");

    await page.evaluate(() => {
      const switcher = document.getElementById("theme-switcher");
      switcher.click();
      switcher.click();
    });
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-theme") === "dark",
      null,
      { timeout: 5000 },
    );
    await page.waitForFunction(() => document.querySelectorAll(".mermaid svg").length >= 2, null, {
      timeout: 30000,
    });
    const after = await page.evaluate(() => ({
      firstGraph: document.querySelector(".mermaid")?.getAttribute("data-graph") ?? "",
      theme: document.documentElement.getAttribute("data-theme"),
      configTheme: window.mermaidConfig?.theme ?? null,
    }));
    assert.equal(after.firstGraph, before.firstGraph);
    assert.equal(after.theme, "dark");
    assert.equal(after.configTheme, "dark");
    assert.deepEqual(pageErrors, []);
  });
});

test("real Algolia InstantSearch 5 + algoliasearch client use a restricted search client", async () => {
  const algoliaDir = await ensurePackage("algoliasearch", "5.68.0");
  const instantDir = await ensurePackage("instantsearch.js", "5.0.1");
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quietFeatures,
      `[params]
enableAlgoliaSearch = true
algoliaAppId = "test-app"
algoliaApiKey = "restricted-search-key"
algoliaIndexName = "test-index"
[params.lib]
host = "/"
[params.lib.path]
algoliasearch = "vendor/algolia/algoliasearch.umd.js"
instantsearch = "vendor/algolia/instantsearch.production.min.js"
`,
    ],
    content: {
      "posts/algolia.md": "---\ntitle: Algolia Lab\ndate: 2026-12-01\n---\nTest body.\n",
    },
    staticFiles: {
      "vendor/algolia/algoliasearch.umd.js": fs.readFileSync(
        path.join(algoliaDir, "dist", "algoliasearch.umd.js"),
        "utf8",
      ),
      "vendor/algolia/instantsearch.production.min.js": fs.readFileSync(
        path.join(instantDir, "dist", "instantsearch.production.min.js"),
        "utf8",
      ),
    },
  });
  const requests = [];
  await withPage(
    site,
    "/posts/algolia/",
    async ({ page, pageErrors, consoleMessages }) => {
      await page.locator("#search-input").focus();
      await page.fill("#search-input", "alpha");
      await page.waitForFunction(
        () => document.querySelectorAll(".summary-title-link").length === 1,
        null,
        { timeout: 15000 },
      );
      const state = await page.evaluate(() => ({
        title: document.querySelector(".summary-title-link")?.textContent ?? "",
        href: document.querySelector(".summary-title-link")?.getAttribute("href") ?? "",
        heading: document.querySelector("#search-results")?.textContent ?? "",
      }));
      assert.equal(state.title, "Real Algolia Result");
      assert.equal(state.href, "/posts/algolia/");
      assert.ok(state.heading.includes("alpha"));
      assert.ok(
        requests.some(
          (request) =>
            request.method === "POST" &&
            new URL(request.url).searchParams.get("x-algolia-api-key") ===
              "restricted-search-key" &&
            new URL(request.url).searchParams.get("x-algolia-application-id") === "test-app" &&
            String(request.body).includes("alpha"),
        ),
        JSON.stringify(requests),
      );
      assert.ok(
        !consoleMessages.some((message) =>
          message.text.includes("Algolia search client is not available"),
        ),
      );
      assert.deepEqual(pageErrors, []);
    },
    {
      routes: [
        {
          pattern: /^https:\/\/[^/]+\.algolia\.net\//,
          handler: async (route) => {
            const request = route.request();
            if (request.method() === "OPTIONS") {
              return route.fulfill({
                status: 204,
                headers: {
                  "access-control-allow-origin": "*",
                  "access-control-allow-headers": "*",
                  "access-control-allow-methods": "POST, OPTIONS",
                },
              });
            }
            requests.push({
              method: request.method(),
              url: request.url(),
              headers: request.headers(),
              body: request.postData() ?? "",
            });
            return route.fulfill({
              status: 200,
              headers: {
                "content-type": "application/json",
                "access-control-allow-origin": "*",
              },
              body: JSON.stringify({
                results: [
                  {
                    hits: [
                      {
                        objectID: "one",
                        url: "/posts/algolia/",
                        title: "Real Algolia Result",
                        summary: "Matched alpha content.",
                      },
                    ],
                    nbHits: 1,
                    page: 0,
                    nbPages: 1,
                    hitsPerPage: 20,
                    processingTimeMS: 1,
                    query: "alpha",
                    params: "query=alpha",
                    exhaustiveNbHits: true,
                    exhaustiveTypo: true,
                    exhaustive: { nbHits: true, typo: true },
                  },
                ],
              }),
            });
          },
        },
      ],
    },
  );
});
