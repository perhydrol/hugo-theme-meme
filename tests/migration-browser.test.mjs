// Browser evidence for the TypeScript migration acceptance batches.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { buildSite, readExampleConfig } from "./lib/site.mjs";
import { migrationCases, multilingualOverride } from "./lib/migration-sites.mjs";
import { observeLunr } from "./lib/lunr-observer.mjs";
import { launchBrowser, openPage, serve } from "./browser.mjs";

let browser;

before(async () => {
  const launched = await launchBrowser();
  browser = launched.browser;
  console.log(`Browser: Chrome/Chromium at ${launched.executablePath ?? "(Playwright bundled)"}`);
});

after(async () => {
  await browser?.close();
});

const quiet = `[params]
mainSections = ["posts"]
enableMediumZoom = false
enableInstantPage = false
enableMathJax = false
enableKaTeX = false
enableMermaid = false
enablePostShare = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableCopy = false
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
`;

async function withPage(site, urlPath, fn, options = {}) {
  const server = await serve(site.publicDir, options.server);
  let session;
  try {
    session = await openPage(browser, server.origin + urlPath, {
      blockFonts: true,
      ...options.page,
      ...(options.viewport ? { viewport: options.viewport } : {}),
    });
    return await fn(session, server);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

async function waitUntil(check, timeout = 8000, label = "condition") {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

test("A: shared throttle preserves leading/trailing calls and callback context", async () => {
  const site = buildSite(migrationCases()[1]);
  await withPage(site, "/posts/lab-post/", async ({ page, pageErrors }) => {
    const result = await page.evaluate(async () => {
      const calls = [];
      const context = {
        name: "context",
        run: window.throttle(function (value) {
          calls.push({ owner: this.name, value });
        }, 80),
      };
      context.run("first");
      context.run("second");
      context.run("last");
      await new Promise((resolve) => setTimeout(resolve, 180));
      return {
        calls,
        delayTime: window.delayTime,
        apiDelay: window.meme.delayTime,
        apiThrottle: window.meme.throttle === window.throttle,
        apiIsObject: typeof window.meme === "object",
        apiTheme: typeof window.meme.getCurrentTheme,
      };
    });
    assert.deepEqual(
      result.calls.map((call) => call.value),
      ["first", "last"],
    );
    assert.ok(result.calls.every((call) => call.owner === "context"));
    assert.equal(result.delayTime, 420);
    assert.equal(result.apiDelay, 420);
    assert.equal(result.apiThrottle, true);
    assert.equal(result.apiIsObject, true);
    assert.equal(result.apiTheme, "undefined", "dark mode API is absent when disabled");
    assert.deepEqual(pageErrors, []);
  });
});

test("A: continuous scrolling updates auto-hide header and back-to-top state", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
enableHeaderAutoHide = true
enableNavToggle = false
enableDarkMode = false
enableBackToTop = true
enableBackToTopAutoHide = true
`,
    ],
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors }) => {
      const initial = await page.evaluate(() => ({
        heightVariable: document.documentElement.style.getPropertyValue("--header-height"),
        headerHeight: document.querySelector(".header").getBoundingClientRect().height,
      }));
      assert.match(initial.heightVariable, /px$/);
      assert.ok(initial.headerHeight > 0);
      assert.ok(Math.abs(parseFloat(initial.heightVariable) - initial.headerHeight) < 1);

      await page.evaluate(() => {
        const spacer = document.createElement("div");
        spacer.id = "scroll-spacer";
        spacer.style.height = "5000px";
        document.body.appendChild(spacer);
        window.scrollTo(0, 600);
      });
      await page.waitForFunction(
        () =>
          document.getElementById("back-to-top").classList.contains("show") &&
          document.querySelector(".header").classList.contains("hide"),
        null,
        { timeout: 4000 },
      );
      let state = await page.evaluate(() => ({
        y: window.scrollY,
        backTop: document.getElementById("back-to-top").classList.contains("show"),
        headerHidden: document.querySelector(".header").classList.contains("hide"),
      }));
      assert.ok(state.y >= 500);
      assert.equal(state.backTop, true);
      assert.equal(state.headerHidden, true);

      await page.evaluate(() => {
        window.scrollTo(0, 1000);
        window.setTimeout(() => window.scrollTo(0, 400), 50);
      });
      await page.waitForFunction(
        () =>
          document.getElementById("back-to-top").classList.contains("show") &&
          !document.querySelector(".header").classList.contains("hide"),
        null,
        { timeout: 4000 },
      );
      state = await page.evaluate(() => ({
        y: window.scrollY,
        backTop: document.getElementById("back-to-top").classList.contains("show"),
        headerHidden: document.querySelector(".header").classList.contains("hide"),
      }));
      assert.ok(state.y <= 450);
      assert.equal(state.backTop, true);
      assert.equal(state.headerHidden, false, "trailing throttle uses the final direction");

      await page.evaluate(() => window.scrollTo(0, 50));
      await page.waitForFunction(
        () =>
          !document.getElementById("back-to-top").classList.contains("show") &&
          !document.querySelector(".header").classList.contains("hide"),
        null,
        { timeout: 4000 },
      );
      state = await page.evaluate(() => ({
        y: window.scrollY,
        backTop: document.getElementById("back-to-top").classList.contains("show"),
        headerHidden: document.querySelector(".header").classList.contains("hide"),
      }));
      assert.ok(state.y <= 100);
      assert.equal(state.backTop, false);
      assert.equal(state.headerHidden, false);
      assert.deepEqual(pageErrors, []);
    },
    { viewport: { width: 1280, height: 800 } },
  );
});

test("A: one nav click toggles once, resize and scroll close it cleanly", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
enableHeaderAutoHide = false
enableHeader = true
headerLayout = "flex"
enableNavToggle = true
enableDarkMode = false
`,
    ],
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors }) => {
      assert.equal(await page.locator(".nav-toggle-inner span").count(), 3);
      await page.evaluate(() => {
        window.__navChanges = 0;
        document.getElementById("nav-toggle").addEventListener("change", () => {
          window.__navChanges += 1;
        });
        const spacer = document.createElement("div");
        spacer.style.height = "5000px";
        document.body.appendChild(spacer);
      });

      await page.evaluate(() => document.querySelector(".nav-toggle").click());
      await page.waitForTimeout(80);
      let state = await page.evaluate(() => ({
        changes: window.__navChanges,
        checked: document.getElementById("nav-toggle").checked,
        headerOpen: document.querySelector(".header").classList.contains("open"),
        labelOpen: document.querySelector(".nav-toggle").classList.contains("open"),
        curtain: document.querySelector(".nav-curtain").style.display,
      }));
      assert.deepEqual(state, {
        changes: 1,
        checked: true,
        headerOpen: true,
        labelOpen: true,
        curtain: "block",
      });

      await page.evaluate(() => document.querySelector(".nav-toggle").click());
      await page.waitForFunction(
        () => !document.querySelector(".nav-curtain").hasAttribute("style"),
        null,
        { timeout: 5000 },
      );
      state = await page.evaluate(() => ({
        changes: window.__navChanges,
        checked: document.getElementById("nav-toggle").checked,
        headerOpen: document.querySelector(".header").classList.contains("open"),
        labelOpen: document.querySelector(".nav-toggle").classList.contains("open"),
        fade: document.querySelector(".header").classList.contains("fade"),
      }));
      assert.deepEqual(state, {
        changes: 2,
        checked: false,
        headerOpen: false,
        labelOpen: false,
        fade: true,
      });

      await page.evaluate(() => document.querySelector(".nav-toggle").click());
      await page.waitForTimeout(80);
      await page.setViewportSize({ width: 1400, height: 800 });
      await page.waitForTimeout(100);
      state = await page.evaluate(() => ({
        changes: window.__navChanges,
        checked: document.getElementById("nav-toggle").checked,
        headerOpen: document.querySelector(".header").classList.contains("open"),
        labelOpen: document.querySelector(".nav-toggle").classList.contains("open"),
        curtainStyle: document.querySelector(".nav-curtain").getAttribute("style"),
      }));
      assert.equal(state.changes, 3);
      assert.equal(state.checked, false);
      assert.equal(state.headerOpen, false);
      assert.equal(state.labelOpen, false);
      assert.ok(!(state.curtainStyle ?? "").includes("block"));

      await page.setViewportSize({ width: 600, height: 800 });
      await page.waitForTimeout(100);
      await page.evaluate(() => document.querySelector(".nav-toggle").click());
      await page.waitForTimeout(80);
      assert.equal(await page.locator("#nav-toggle").isChecked(), true);
      await page.evaluate(() => window.scrollTo(0, 500));
      await page.waitForTimeout(600);
      assert.equal(await page.locator("#nav-toggle").isChecked(), false);
      assert.equal(
        await page.locator(".header").evaluate((element) => element.classList.contains("open")),
        false,
      );
      assert.deepEqual(pageErrors, []);
    },
    { viewport: { width: 600, height: 800 } },
  );
});

test("A: multilingual hover controls the menu and links navigate to the translated page", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [multilingualOverride, quiet],
    content: {
      "posts/hello.en.md": "---\ntitle: Hello EN\ndate: 2026-12-01\n---\nEnglish body.\n",
      "posts/hello.de.md": "---\ntitle: Hallo DE\ndate: 2026-12-01\n---\nDeutscher Text.\n",
    },
  });
  await withPage(site, "/en/posts/hello/", async ({ page, pageErrors }) => {
    const switcher = page.locator("#lang-switcher");
    await switcher.waitFor();
    assert.equal(await page.locator("#langs").evaluate((element) => element.style.display), "");
    await switcher.hover();
    assert.equal(
      await page.locator("#langs").evaluate((element) => element.style.display),
      "block",
    );
    assert.equal(await page.locator("#langs a").textContent(), "Deutsch");
    assert.equal(await page.locator("#langs a").getAttribute("href"), "/de/posts/hello/");
    await page.mouse.move(2, 2);
    assert.equal(await page.locator("#langs").evaluate((element) => element.style.display), "none");
    await switcher.hover();
    await page.locator("#langs a").click();
    await page.waitForURL("**/de/posts/hello/");
    assert.match(
      await page.locator("script[src*='/js/meme.min.']").getAttribute("src"),
      /^\/de\/js\/meme\.min\./,
    );
    assert.equal(await page.evaluate(() => document.documentElement.lang), "de-DE");
    assert.match(await page.locator("h1").first().innerText(), /Hallo DE/);
    assert.deepEqual(pageErrors, []);
  });

  const single = buildSite({
    config: readExampleConfig("en"),
    overrides: [quiet, "[params]\nenableLangToggle = true\nenableDarkMode = false\n"],
  });
  await withPage(single, "/posts/lab-post/", async ({ page, pageErrors }) => {
    assert.equal(await page.locator("#lang-switcher").count(), 0);
    assert.equal(await page.evaluate(() => typeof window.getCurrentTheme), "undefined");
    assert.deepEqual(pageErrors, []);
  });
});

test("A: force HTTPS redirects only for production and a matching target host", async () => {
  const redirectPath = "/posts/lab-post/";

  const matchingPort = await freePort();
  const matchingBase = `http://127.0.0.1:${matchingPort}/`;
  const matchingSite = buildSite({
    config: readExampleConfig("en"),
    overrides: [quiet, "[params]\nenableForceHTTPS = true\nenableDarkMode = false\n"],
    baseURL: matchingBase,
  });
  const matchingServer = await serve(matchingSite.publicDir, { port: matchingPort });
  let matchingSession;
  try {
    const requested = [];
    matchingSession = await openPage(browser, matchingBase + redirectPath.slice(1), {
      routes: [
        {
          pattern: `https://127.0.0.1:${matchingPort}/**`,
          handler: (route) => {
            requested.push(route.request().url());
            return route.fulfill({
              status: 200,
              contentType: "text/html; charset=utf-8",
              body: "<!doctype html><h1 id='upgraded'>HTTPS target</h1>",
            });
          },
        },
      ],
    });
    assert.equal(new URL(matchingSession.page.url()).protocol, "https:");
    assert.equal(new URL(matchingSession.page.url()).pathname, redirectPath);
    assert.equal(new URL(matchingSession.page.url()).host, `127.0.0.1:${matchingPort}`);
    assert.ok(requested.length >= 1);
    assert.equal(await matchingSession.page.locator("#upgraded").textContent(), "HTTPS target");
    assert.deepEqual(matchingSession.pageErrors, []);
  } finally {
    await matchingSession?.context.close();
    await matchingServer.close();
    matchingSite.cleanup();
  }

  for (const variant of [
    {
      name: "different target host",
      environment: "production",
      baseURL: "http://different.example/",
    },
    {
      name: "development environment",
      environment: "development",
      baseURL: `http://127.0.0.1:${await freePort()}/`,
    },
  ]) {
    const fixedPort =
      variant.environment === "development" ? Number(new URL(variant.baseURL).port) : 0;
    const site = buildSite({
      config: readExampleConfig("en"),
      overrides: [quiet, "[params]\nenableForceHTTPS = true\nenableDarkMode = false\n"],
      environment: variant.environment,
      baseURL: variant.baseURL,
    });
    const server = await serve(site.publicDir, { port: fixedPort });
    let session;
    try {
      let httpsRequests = 0;
      session = await openPage(browser, server.origin + redirectPath, {
        routes: [
          {
            pattern: `https://127.0.0.1:${server.port}/**`,
            handler: (route) => {
              httpsRequests += 1;
              return route.fulfill({ status: 200, body: "unexpected upgrade" });
            },
          },
        ],
      });
      await session.page.waitForTimeout(350);
      assert.equal(new URL(session.page.url()).protocol, "http:", variant.name);
      assert.equal(httpsRequests, 0, variant.name);
      assert.deepEqual(session.pageErrors, []);
    } finally {
      await session?.context.close();
      await server.close();
      site.cleanup();
    }
  }
});

test("A: pages without optional target nodes initialize without uncaught errors", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
enableHeaderAutoHide = true
enableBackToTop = true
enableBackToTopAutoHide = true
enableDarkMode = false
enableNavToggle = true
`,
    ],
    layouts: {
      "partials/header.html": "",
      "partials/components/back-to-top.html": "",
      "partials/components/multilingual.html": "",
    },
  });
  const server = await serve(site.publicDir);
  try {
    for (const pathName of ["/", "/posts/lab-post/", "/404.html"]) {
      const session = await openPage(browser, server.origin + pathName, { blockFonts: true });
      try {
        await session.page.waitForTimeout(150);
        assert.deepEqual(session.pageErrors, [], pathName);
        if (pathName === "/404.html") {
          assert.equal(await session.page.locator("script[src]").count(), 0);
        }
      } finally {
        await session.context.close();
      }
    }
  } finally {
    await server.close();
    site.cleanup();
  }
});

test("B: dark mode applies preferences before DOMContentLoaded and cycles light, dark, system", async () => {
  const earlyProbe = `
window.__themeReadyStates = [];
document.addEventListener("readystatechange", () => {
    window.__themeReadyStates.push({
        state: document.readyState,
        theme: document.documentElement
            ? document.documentElement.getAttribute("data-theme")
            : null,
    });
});
`;
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
enableDarkMode = true
defaultTheme = "light"
overrideSystemPreferences = false
themeColor = "#f8fafc"
themeColorDark = "#0f172a"
`,
    ],
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors }) => {
      const read = () =>
        page.evaluate(() => ({
          theme: document.documentElement.getAttribute("data-theme"),
          current: window.getCurrentTheme?.(),
          meta: document.querySelector('meta[name="theme-color"]').getAttribute("content"),
          stored: localStorage.getItem("theme"),
          light: document.querySelector(".theme-icon-light").style.display,
          dark: document.querySelector(".theme-icon-dark").style.display,
          system: document.querySelector(".theme-icon-system").style.display,
        }));
      let state = await read();
      assert.equal(state.theme, "light");
      assert.equal(state.current, "light");
      assert.equal(state.meta, "#f8fafc");
      assert.equal(state.stored, null);
      assert.deepEqual(
        { light: state.light, dark: state.dark, system: state.system },
        { light: "none", dark: "none", system: "inline-block" },
      );

      const readyStates = await page.evaluate(() => window.__themeReadyStates);
      const interactive = readyStates.find((entry) => entry.state === "interactive");
      assert.ok(interactive, "readystatechange reached interactive");
      assert.equal(interactive.theme, "light", "data-theme was set before DOMContentLoaded");

      const clickTheme = async () => {
        await page.evaluate(() => document.getElementById("theme-switcher").click());
        await page.waitForTimeout(50);
      };
      await clickTheme();
      state = await read();
      assert.equal(state.stored, "light");
      assert.equal(state.theme, "light");
      assert.equal(state.light, "inline-block");

      await clickTheme();
      state = await read();
      assert.equal(state.stored, "dark");
      assert.equal(state.theme, "dark");
      assert.equal(state.current, "dark");
      assert.equal(state.meta, "#0f172a");
      assert.equal(state.dark, "inline-block");

      await clickTheme();
      state = await read();
      assert.equal(state.stored, "system");
      assert.equal(state.theme, "light");
      assert.equal(state.meta, "#f8fafc");
      assert.equal(state.system, "inline-block");

      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-theme") === "dark",
      );
      state = await read();
      assert.equal(state.current, "dark");
      assert.equal(state.meta, "#0f172a");
      assert.equal(state.stored, "system");

      await page.emulateMedia({ colorScheme: "light" });
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-theme") === "light",
      );
      await clickTheme();
      state = await read();
      assert.equal(state.stored, "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForTimeout(200);
      state = await read();
      assert.equal(state.theme, "light", "a saved user preference ignores system changes");
      assert.equal(state.stored, "light");
      assert.deepEqual(pageErrors, []);
    },
    { page: { colorScheme: "light", initScripts: [earlyProbe] } },
  );
});

test("B: overrideSystemPreferences pins the configured theme and blocks switching", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
enableDarkMode = true
defaultTheme = "dark"
overrideSystemPreferences = true
themeColor = "#ffffff"
themeColorDark = "#101010"
`,
    ],
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors }) => {
      const state = await page.evaluate(() => {
        const before = {
          theme: document.documentElement.getAttribute("data-theme"),
          current: window.getCurrentTheme(),
          meta: document.querySelector('meta[name="theme-color"]').getAttribute("content"),
          darkIcon: document.querySelector(".theme-icon-dark").style.display,
          stored: localStorage.getItem("theme"),
        };
        document.getElementById("theme-switcher").click();
        return {
          before,
          after: {
            theme: document.documentElement.getAttribute("data-theme"),
            current: window.getCurrentTheme(),
            meta: document.querySelector('meta[name="theme-color"]').getAttribute("content"),
            stored: localStorage.getItem("theme"),
          },
        };
      });
      assert.equal(state.before.theme, "dark");
      assert.equal(state.before.current, "dark");
      assert.equal(state.before.meta, "#101010");
      assert.equal(state.before.darkIcon, "inline-block");
      assert.equal(state.before.stored, "light");
      assert.deepEqual(state.after, {
        theme: state.before.theme,
        current: state.before.current,
        meta: state.before.meta,
        stored: state.before.stored,
      });
      await page.emulateMedia({ colorScheme: "light" });
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => window.getCurrentTheme()), "dark");
      assert.deepEqual(pageErrors, []);
    },
    {
      page: {
        colorScheme: "light",
        initScripts: [`try { localStorage.setItem("theme", "light"); } catch {}`],
      },
    },
  );
});

test("B: storage events sync tabs and comment iframes receive the matching theme", async () => {
  const setup = `
if (window.top === window) {
    try {
        if (localStorage.getItem("theme") === null) {
            localStorage.setItem("theme", "dark");
        }
    } catch {}
    window.__themeMessages = [];
    document.addEventListener("DOMContentLoaded", () => {
        for (const className of ["giscus-frame", "utterances-frame"]) {
            const frame = document.createElement("iframe");
            frame.className = className;
            document.body.appendChild(frame);
            frame.contentWindow.postMessage = (message, targetOrigin) => {
                window.__themeMessages.push({ className, message, targetOrigin });
            };
        }
    }, true);
}
`;
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
enableDarkMode = true
defaultTheme = "light"
overrideSystemPreferences = false
themeColor = "#f8fafc"
themeColorDark = "#0f172a"
enableComments = true
autoLoadComments = false
enableGiscus = true
enableUtterances = true
giscusTheme = "light"
giscusThemeDark = "dark"
utterancesTheme = "github-light"
utterancesThemeDark = "photon-dark"
`,
    ],
  });
  const server = await serve(site.publicDir);
  let session;
  let second;
  try {
    session = await openPage(browser, server.origin + "/posts/lab-post/", {
      blockFonts: true,
      colorScheme: "light",
      initScripts: [setup],
    });
    const { page } = session;
    const lastMessage = (className) =>
      page.evaluate(
        (name) => window.__themeMessages.filter((entry) => entry.className === name).at(-1) ?? null,
        className,
      );
    await page.waitForFunction(() => window.__themeMessages.length >= 2);
    assert.deepEqual((await lastMessage("giscus-frame")).message, {
      giscus: { setConfig: { theme: "dark" } },
    });
    assert.equal((await lastMessage("giscus-frame")).targetOrigin, "https://giscus.app");
    assert.deepEqual((await lastMessage("utterances-frame")).message, {
      type: "set-theme",
      theme: "photon-dark",
    });
    assert.equal((await lastMessage("utterances-frame")).targetOrigin, "https://utteranc.es");

    const secondErrors = [];
    second = await session.context.newPage();
    second.on("pageerror", (error) => secondErrors.push(String(error)));
    await second.goto(server.origin + "/posts/lab-post/", { waitUntil: "load" });
    const secondState = () =>
      second.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        meta: document.querySelector('meta[name="theme-color"]').getAttribute("content"),
        stored: localStorage.getItem("theme"),
        light: document.querySelector(".theme-icon-light").style.display,
        dark: document.querySelector(".theme-icon-dark").style.display,
        system: document.querySelector(".theme-icon-system").style.display,
      }));
    let other = await secondState();
    assert.equal(other.theme, "dark");
    assert.equal(other.dark, "inline-block");

    const clickTheme = async () => {
      await page.evaluate(() => document.getElementById("theme-switcher").click());
      await page.waitForTimeout(80);
    };
    await clickTheme(); // dark -> system, OS is light
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-theme") === "light",
    );
    assert.deepEqual((await lastMessage("giscus-frame")).message, {
      giscus: { setConfig: { theme: "light" } },
    });
    assert.deepEqual((await lastMessage("utterances-frame")).message, {
      type: "set-theme",
      theme: "github-light",
    });
    await second.waitForFunction(
      () => document.documentElement.getAttribute("data-theme") === "light",
    );
    other = await secondState();
    assert.equal(other.stored, "system");
    assert.equal(other.system, "inline-block");
    assert.equal(other.meta, "#f8fafc");

    await clickTheme(); // system -> light
    await second.waitForFunction(
      () =>
        localStorage.getItem("theme") === "light" &&
        document.querySelector(".theme-icon-light").style.display === "inline-block",
    );
    other = await secondState();
    assert.equal(other.theme, "light");

    await clickTheme(); // light -> dark
    await second.waitForFunction(
      () =>
        document.documentElement.getAttribute("data-theme") === "dark" &&
        document.querySelector(".theme-icon-dark").style.display === "inline-block",
    );
    other = await secondState();
    assert.equal(other.stored, "dark");
    assert.equal(other.meta, "#0f172a");
    assert.deepEqual((await lastMessage("giscus-frame")).message, {
      giscus: { setConfig: { theme: "dark" } },
    });
    assert.deepEqual((await lastMessage("utterances-frame")).message, {
      type: "set-theme",
      theme: "photon-dark",
    });
    assert.deepEqual(session.pageErrors, []);
    assert.deepEqual(secondErrors, []);
  } finally {
    await second?.close();
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
});

const mermaidStub = `
window.__mermaidCalls = [];
window.mermaid = {
    initialize(config) {
        window.__mermaidCalls.push({ type: "initialize", theme: config.theme });
    },
    init() {
        window.__mermaidCalls.push({ type: "init" });
    },
};
`;

test("B: Mermaid template publishes config and redraw uses the dark/light theme", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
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
mermaid = "vendor/mermaid-stub.js"
`,
    ],
    staticFiles: { "vendor/mermaid-stub.js": mermaidStub },
    layouts: {
      "partials/custom/script.html":
        '<div class="mermaid" id="mermaid-fixture">graph TD; A--&gt;B;</div>',
    },
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors, requests }) => {
      assert.ok(requests.some((url) => url.endsWith("/vendor/mermaid-stub.js")));
      const initial = await page.evaluate(() => ({
        theme: window.getCurrentTheme(),
        configTheme: window.mermaidConfig?.theme,
        calls: window.__mermaidCalls,
        graph: document.getElementById("mermaid-fixture").getAttribute("data-graph"),
        text: document.getElementById("mermaid-fixture").textContent,
      }));
      assert.equal(initial.theme, "dark");
      assert.equal(typeof initial.configTheme, "string");
      assert.equal(initial.calls.at(-2).theme, "dark");
      assert.equal(initial.calls.at(-2).type, "initialize");
      assert.equal(initial.calls.at(-1).type, "init");
      assert.equal(initial.graph, initial.text);

      await page.evaluate(() => {
        const diagram = document.getElementById("mermaid-fixture");
        diagram.setAttribute("data-processed", "true");
        diagram.innerHTML = "<svg>old rendering</svg>";
        window.__mermaidCalls.length = 0;
        document.getElementById("theme-switcher").click();
      });
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-theme") === "light",
      );
      let after = await page.evaluate(() => {
        const diagram = document.getElementById("mermaid-fixture");
        return {
          processed: diagram.getAttribute("data-processed"),
          text: diagram.textContent,
          calls: window.__mermaidCalls,
          configTheme: window.mermaidConfig.theme,
        };
      });
      assert.equal(after.processed, null);
      assert.equal(after.text, initial.text);
      assert.equal(after.configTheme, "default");
      assert.equal(after.calls.at(-2).theme, "default");
      assert.equal(after.calls.at(-2).type, "initialize");
      assert.equal(after.calls.at(-1).type, "init");

      await page.evaluate(() => {
        window.__mermaidCalls.length = 0;
        document.getElementById("theme-switcher").click();
      });
      await page.waitForFunction(
        () => document.documentElement.getAttribute("data-theme") === "dark",
      );
      after = await page.evaluate(() => ({
        calls: window.__mermaidCalls,
        configTheme: window.mermaidConfig.theme,
      }));
      assert.equal(after.configTheme, "dark");
      assert.equal(after.calls.at(-2).theme, "dark");
      assert.equal(after.calls.at(-1).type, "init");
      assert.deepEqual(pageErrors, []);
    },
    { page: { colorScheme: "dark" } },
  );
});

const giscusStub = `
window.__giscusLoads = (window.__giscusLoads || 0) + 1;
window.__giscusTheme = document.currentScript?.dataset?.theme ?? null;
`;

function commentsSite({ autoLoad, giscusPath = "/vendor/giscus.js", enabled = true, files = {} }) {
  const providerFlags = enabled
    ? `enableGiscus = true
giscusRepo = "owner/repo"
giscusRepoId = "repo-id"
giscusCategory = "General"
giscusCategoryId = "category-id"
giscusMapping = "pathname"
giscusInputPosition = "top"
giscusLang = "en"
`
    : `enableGiscus = false
enableUtterances = false
enableValine = false
enableGitalk = false
enableDisqus = false
enableRemark42 = false
`;
  return buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableComments = true
autoLoadComments = ${autoLoad}
${providerFlags}
[params.lib]
host = "/"
[params.lib.path]
giscus = "${giscusPath}"
`,
    ],
    staticFiles: files,
  });
}

test("B: comments auto-load once and a manual toggle loads once before hiding", async () => {
  const auto = commentsSite({
    autoLoad: true,
    files: { "vendor/giscus.js": giscusStub },
  });
  await withPage(auto, "/posts/lab-post/", async ({ page, pageErrors, requests }) => {
    await page.waitForFunction(() => window.__giscusLoads === 1, null, { timeout: 5000 });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__giscusLoads), 1);
    assert.equal(await page.evaluate(() => window.__giscusTheme), "light");
    assert.equal(requests.filter((url) => url.endsWith("/vendor/giscus.js")).length, 1);
    assert.equal(await page.locator("script[src='/vendor/giscus.js']").count(), 1);
    assert.equal(await page.locator("#load-comments").count(), 0);
    assert.deepEqual(pageErrors, []);
  });

  const manual = commentsSite({
    autoLoad: false,
    files: { "vendor/giscus.js": giscusStub },
  });
  await withPage(manual, "/posts/lab-post/", async ({ page, pageErrors, requests }) => {
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__giscusLoads ?? 0), 0);
    assert.equal(requests.filter((url) => url.endsWith("/vendor/giscus.js")).length, 0);
    await page.locator("#load-comments").click();
    await page.waitForFunction(() => window.__giscusLoads === 1, null, { timeout: 5000 });
    assert.equal(
      await page.locator("#load-comments").evaluate((element) => element.style.display),
      "none",
    );
    await page.evaluate(() => document.getElementById("load-comments").click());
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__giscusLoads), 1);
    assert.equal(requests.filter((url) => url.endsWith("/vendor/giscus.js")).length, 1);
    assert.deepEqual(pageErrors, []);
  });
});

test("B: comments without a provider or with a failing script do not break other initialization", async () => {
  const noProvider = commentsSite({ autoLoad: true, enabled: false });
  await withPage(noProvider, "/posts/lab-post/", async ({ page, pageErrors }) => {
    assert.equal(await page.evaluate(() => typeof window.loadComments), "undefined");
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.getCurrentTheme()), "light");
    await page.evaluate(() => document.getElementById("theme-switcher").click());
    await page.evaluate(() => document.getElementById("theme-switcher").click());
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => window.getCurrentTheme()), "dark");
    assert.deepEqual(pageErrors, []);
  });

  const failing = commentsSite({
    autoLoad: true,
    giscusPath: "/vendor/missing-giscus.js",
  });
  await withPage(failing, "/posts/lab-post/", async ({ page, pageErrors, responses, requests }) => {
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => typeof window.loadComments), "function");
    assert.ok(
      requests.some((url) => url.endsWith("/vendor/missing-giscus.js")),
      "the provider loader attempted its script request",
    );
    assert.ok(
      responses.some(
        (response) => response.url.endsWith("/vendor/missing-giscus.js") && response.status === 404,
      ),
    );
    assert.equal(await page.evaluate(() => window.__giscusLoads ?? 0), 0);
    await page.evaluate(() => document.getElementById("theme-switcher").click());
    await page.evaluate(() => document.getElementById("theme-switcher").click());
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => window.getCurrentTheme()), "dark");
    assert.deepEqual(pageErrors, []);
  });
});

const copyContent = `---
title: "Copy Lab"
date: 2026-12-01
---

Plain code:

\`\`\`js
const plain = "<value>";
console.log(plain);
\`\`\`

Numbered code:

\`\`\`js {linenos=table}
const a = 1;
const b = "two";
\`\`\`
`;

function copySite({ files = {}, clipboardPath = "vendor/clipboard.js", locale } = {}) {
  return buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableCopy = true
enableCopyAutoHide = true
enableDarkMode = false

[markup.highlight]
lineNos = false
lineNumbersInTable = false

[params.lib]
host = "/"
[params.lib.path]
clipboard = "${clipboardPath}"
`,
    ],
    content: { "posts/copy-lab.md": copyContent },
    staticFiles: files,
    extraFiles: locale ? { "i18n/en.toml": locale } : {},
  });
}

const copyLocale = `[copy]
other = "复制 \\"代码\\"\\n第二行"
[copied]
other = "已复制 \\"✓\\"\\n第二行"
`;

test("B: copy handles plain blocks, line-number tables, interpolation and auto-hide", async () => {
  const init = `
window.__clipboard = { calls: [], mode: "resolve" };
Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    get() {
        return {
            writeText(text) {
                window.__clipboard.calls.push(text);
                return window.__clipboard.mode === "reject"
                    ? Promise.reject(new Error("Clipboard denied"))
                    : Promise.resolve();
            },
        };
    },
});
`;
  const site = copySite({ locale: copyLocale });
  await withPage(
    site,
    "/posts/copy-lab/",
    async ({ page, pageErrors, consoleMessages }) => {
      await page.waitForSelector(".copy-button", { state: "attached" });
      assert.equal(await page.locator(".copy-button").count(), 2);
      assert.equal(await page.locator("table.lntable").count(), 1);
      assert.equal(await page.locator(".highlight > pre").count(), 1);
      const expectedCopy = '复制 "代码"\n第二行';
      const expectedCopied = '已复制 "✓"\n第二行';
      assert.equal(await page.locator(".copy-button").first().textContent(), expectedCopy);

      let visibility = await page.evaluate(() => {
        const button = document.querySelector(".copy-button");
        const highlight = document.querySelector(".highlight");
        highlight.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        return {
          visibility: button.style.visibility,
          opacity: button.style.opacity,
        };
      });
      assert.deepEqual(visibility, { visibility: "visible", opacity: "1" });
      visibility = await page.evaluate(() => {
        const button = document.querySelector(".copy-button");
        const highlight = document.querySelector(".highlight");
        highlight.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
        return {
          visibility: button.style.visibility,
          opacity: button.style.opacity,
        };
      });
      assert.deepEqual(visibility, { visibility: "hidden", opacity: "0" });

      const expectedTexts = await page.evaluate(() => {
        const plain = document.querySelector(".highlight > pre").querySelector("code").innerText;
        const numbered = document
          .querySelector("table.lntable")
          .querySelectorAll(".lntd")[1].innerText;
        return { plain, numbered };
      });
      assert.ok(expectedTexts.plain.includes('const plain = "<value>";'));
      assert.ok(expectedTexts.numbered.includes('const b = "two";'));
      assert.ok(!expectedTexts.numbered.includes("复制"));

      const plainButton = page.locator(".highlight > pre .copy-button");
      await plainButton.evaluate((button) => button.click());
      await page.waitForFunction(
        (expected) =>
          document.querySelector(".highlight > pre .copy-button").textContent === expected,
        expectedCopied,
      );
      assert.deepEqual(await page.evaluate(() => window.__clipboard.calls), [expectedTexts.plain]);
      assert.ok(!expectedTexts.plain.includes(expectedCopy));
      await page.waitForFunction(
        (expected) =>
          document.querySelector(".highlight > pre .copy-button").textContent === expected,
        expectedCopy,
        { timeout: 2500 },
      );

      await page.locator("table.lntable .copy-button").evaluate((button) => button.click());
      await page.waitForFunction(() => window.__clipboard.calls.length === 2);
      const calls = await page.evaluate(() => window.__clipboard.calls);
      assert.deepEqual(calls[1], expectedTexts.numbered);
      assert.notEqual(calls[1], calls[0]);
      assert.ok(!calls[1].includes("复制"));
      assert.ok(!calls[1].includes("第二行"));

      await page.evaluate(() => {
        window.__clipboard.mode = "reject";
      });
      await plainButton.evaluate((button) => button.click());
      await page.waitForFunction(
        () => document.querySelector(".highlight > pre .copy-button").textContent === "Error",
      );
      assert.ok(!(await page.evaluate(() => window.__clipboard.calls.at(-1))).includes("✓"));
      assert.ok(consoleMessages.some((message) => message.text.includes("Clipboard denied")));
      assert.deepEqual(pageErrors, []);
    },
    { page: { initScripts: [init], colorScheme: "light" } },
  );
});

const clipboardStub = `
window.__fallbackCalls = [];
window.clipboard = {
    writeText(text) {
        window.__fallbackCalls.push(text);
        return Promise.resolve();
    },
};
`;

const removeNativeClipboard = `
try {
    Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: undefined,
    });
} catch (error) {
    window.__clipboardStubError = String(error);
}
`;

test("B: clipboard-polyfill fallback succeeds and its load failure stays contained", async () => {
  const success = copySite({
    files: { "vendor/clipboard.js": clipboardStub },
    locale: copyLocale,
  });
  await withPage(
    success,
    "/posts/copy-lab/",
    async ({ page, pageErrors, requests }) => {
      await page.waitForSelector(".copy-button", { state: "attached", timeout: 5000 });
      assert.equal(await page.evaluate(() => window.__clipboardStubError ?? null), null);
      assert.ok(requests.some((url) => url.endsWith("/vendor/clipboard.js")));
      const code = await page
        .locator(".highlight > pre code")
        .evaluate((element) => element.innerText);
      await page.locator(".highlight > pre .copy-button").evaluate((button) => button.click());
      await page.waitForFunction(() => window.__fallbackCalls.length === 1);
      assert.deepEqual(await page.evaluate(() => window.__fallbackCalls), [code]);
      await page.waitForFunction(
        (expected) =>
          document.querySelector(".highlight > pre .copy-button").textContent === expected,
        '已复制 "✓"\n第二行',
      );
      assert.deepEqual(pageErrors, []);
    },
    { page: { initScripts: [removeNativeClipboard], colorScheme: "light" } },
  );

  const failure = copySite({ clipboardPath: "vendor/missing-clipboard.js" });
  await withPage(
    failure,
    "/posts/copy-lab/",
    async ({ page, pageErrors, consoleMessages, responses }) => {
      await page.waitForTimeout(650);
      assert.equal(await page.locator(".copy-button").count(), 0);
      assert.ok(
        responses.some(
          (response) =>
            response.url.endsWith("/vendor/missing-clipboard.js") && response.status === 404,
        ),
      );
      assert.ok(
        consoleMessages.some((message) =>
          message.text.includes("Could not load the clipboard fallback script"),
        ),
      );
      await page.evaluate(() => document.getElementById("theme-switcher")?.click());
      assert.deepEqual(pageErrors, []);
    },
    { page: { initScripts: [removeNativeClipboard], colorScheme: "light" } },
  );
});

const algoliasearchStub = `
window.__algoliaClient = null;
window.algoliasearch = {
    algoliasearch(appId, apiKey) {
        window.__algoliaClient = { appId, apiKey };
        return {
            search() {
                return Promise.resolve({ results: [] });
            },
            addAlgoliaAgent() {},
        };
    },
};
`;

const instantsearchStub = `
window.__algolia = {
    options: null,
    started: 0,
    widgets: [],
    queries: [],
    renderCount: 0,
    hits: null,
};
window.instantsearch = function (options) {
    const state = window.__algolia;
    state.options = options;
    const widgets = [];
    state.widgets = widgets;
    const hit1 = {
        url: "/posts/alpha/",
        title: "Alpha Result",
        summary:
            Array.from({ length: 72 }, (_, index) => "word" + (index + 1)).join(" ") +
            ". Later hidden sentence.",
    };
    const hit2 = {
        url: "/posts/beta/",
        title: "Beta Result",
        summary: "Second result summary. Hidden after stop.",
    };
    function dispatch(query) {
        if (query === "throw") {
            throw new Error("fake search network down");
        }
        if (query === "failure") {
            return Promise.reject(new Error("fake search network down"));
        }
        let hits = [hit1, hit2];
        if (query === "one") {
            hits = [hit1];
        } else if (query === "none") {
            hits = [];
        }
        state.hits = hits;
        state.renderCount += 1;
        for (const widget of widgets) {
            if (typeof widget.render === "function") {
                widget.render({ state: { query }, results: { hits } });
            }
        }
        return Promise.resolve();
    }
    const helper = {
        setQuery(query) {
            state.queries.push(query);
            return {
                search() {
                    return dispatch(query);
                },
            };
        },
    };
    return {
        addWidget(widget) {
            widgets.push(widget);
        },
        start() {
            state.started += 1;
            for (const widget of widgets) {
                if (typeof widget.init === "function") {
                    widget.init({ helper });
                }
            }
        },
    };
};
`;

const searchLocale = `[searchResultsNone]
other = "无结果：\\"{{ .Term }}\\"\\n第二行"
[searchResultsTitle]
one = "找到 1 条：\\"{{ .Term }}\\"\\n唯一"
other = "找到 {{ .Count }} 条：\\"{{ .Term }}\\"\\n多行"
`;

function algoliaSite() {
  return buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableAlgoliaSearch = true
enableLunrSearch = false
algoliaAppId = "app-\\"quoted\\"-测试"
algoliaApiKey = "key-\\\\slash-\\"quote\\""
algoliaIndexName = "index-name"
`,
    ],
    extraFiles: { "i18n/en.toml": searchLocale },
  });
}

test("C: Algolia renders success, one, empty and failure states with safe localized strings", async () => {
  const site = algoliaSite();
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors, consoleMessages, requests }) => {
      assert.equal(await page.evaluate(() => window.__algolia.started), 1);
      assert.deepEqual(await page.evaluate(() => window.__algoliaClient), {
        appId: 'app-"quoted"-测试',
        apiKey: 'key-\\slash-"quote"',
      });
      assert.equal(await page.evaluate(() => window.__algolia.options.indexName), "index-name");
      assert.ok(
        requests.some((url) =>
          url.includes("instantsearch.js@5.0.1/dist/instantsearch.production.min.js"),
        ),
      );
      assert.ok(
        requests.some((url) => url.includes("algoliasearch@5.68.0/dist/algoliasearch.umd.js")),
      );
      assert.ok(!requests.some((url) => url.includes("lunr@")));
      assert.ok(!requests.some((url) => url.endsWith("/search.json")));

      await page.evaluate(() => document.querySelector(".nav-toggle").click());
      await page.waitForTimeout(50);
      assert.equal(await page.locator("#nav-toggle").isChecked(), true);
      await page.locator("#search-input").focus();
      await page.fill("#search-input", "alpha");
      await page.waitForFunction(
        () => document.querySelectorAll(".summary-title-link").length === 2,
      );
      assert.equal(await page.locator("#nav-toggle").isChecked(), false);
      let state = await page.evaluate(() => ({
        heading: document.querySelector("#search-results").textContent,
        title: document.title,
        links: [...document.querySelectorAll(".summary-title-link")].map((link) => ({
          text: link.textContent,
          href: link.getAttribute("href"),
        })),
        summaries: [...document.querySelectorAll(".summary")].map((element) => element.textContent),
        bodyGone: document.querySelector(".post-body") === null,
      }));
      assert.equal(state.heading, '找到 2 条："alpha"\n多行');
      assert.equal(state.title, state.heading.replace(/\s+/g, " "));
      assert.deepEqual(state.links, [
        { text: "Alpha Result", href: "/posts/alpha/" },
        { text: "Beta Result", href: "/posts/beta/" },
      ]);
      assert.equal(state.bodyGone, true);
      assert.ok(state.summaries[0].includes("word72."));
      assert.ok(!state.summaries[0].includes("Later hidden"));
      assert.equal(state.summaries[1], "Second result summary. Hidden after stop.");

      await page.locator("#search-input").focus();
      await page.fill("#search-input", "one");
      await page.waitForFunction(
        () => document.querySelectorAll(".summary-title-link").length === 1,
      );
      assert.equal(await page.locator("#search-results").textContent(), '找到 1 条："one"\n唯一');

      await page.locator("#search-input").focus();
      await page.fill("#search-input", "none");
      await page.waitForFunction(() =>
        document.querySelector("#search-results")?.textContent.includes("无结果"),
      );
      assert.equal(await page.locator("#search-results").textContent(), '无结果："none"\n第二行');
      assert.equal(await page.locator(".summary-title-link").count(), 0);

      const renderCount = await page.evaluate(() => window.__algolia.renderCount);
      await page.locator("#search-input").focus();
      await page.fill("#search-input", "failure");
      await page.waitForFunction(() => window.__algolia.queries.includes("failure"));
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => window.__algolia.renderCount), renderCount);
      assert.ok(
        consoleMessages.some((message) => message.text.includes("fake search network down")),
      );
      assert.equal(await page.locator("#menu").count(), 1);
      await page.evaluate(() => document.getElementById("theme-switcher").click());
      await page.evaluate(() => document.getElementById("theme-switcher").click());
      await page.waitForTimeout(80);
      assert.equal(await page.evaluate(() => window.getCurrentTheme()), "dark");

      await page.locator("#search-input").focus();
      await page.fill("#search-input", "alpha");
      await page.waitForFunction(
        () => document.querySelectorAll(".summary-title-link").length === 2,
      );
      assert.equal(await page.locator("#search-results").textContent(), '找到 2 条："alpha"\n多行');
      assert.deepEqual(pageErrors, []);
    },
    {
      viewport: { width: 600, height: 800 },
      page: {
        colorScheme: "light",
        routes: [
          {
            pattern: "https://cdn.jsdelivr.net/npm/algoliasearch@5.68.0/dist/algoliasearch.umd.js",
            handler: (route) =>
              route.fulfill({
                status: 200,
                contentType: "text/javascript; charset=utf-8",
                body: algoliasearchStub,
              }),
          },
          {
            pattern:
              "https://cdn.jsdelivr.net/npm/instantsearch.js@5.0.1/dist/instantsearch.production.min.js",
            handler: (route) =>
              route.fulfill({
                status: 200,
                contentType: "text/javascript; charset=utf-8",
                body: instantsearchStub,
              }),
          },
        ],
      },
    },
  );
});

test("C: both searches enabled initialize once and react to their own trigger", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableAlgoliaSearch = true
enableLunrSearch = true
algoliaAppId = "double-app"
algoliaApiKey = "double-key"
algoliaIndexName = "double-index"
`,
    ],
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors }) => {
      await page.waitForFunction(() => window.__algolia?.started === 1);
      await page.locator("#search-input").focus();
      await page.fill("#search-input", "modernization");
      await page.waitForFunction(
        () => document.querySelectorAll(".summary-title-link").length === 2,
      );
      assert.equal(await page.evaluate(() => window.__algolia.started), 1);
      assert.equal(await page.evaluate(() => window.__algolia.renderCount), 1);

      await page.press("#search-input", "Enter");
      await page.waitForFunction(
        () =>
          window.__memeLunrObserver.calls === 1 &&
          document.querySelector("#search-results")?.textContent.includes("Found one result"),
      );
      assert.equal(await page.evaluate(() => window.__memeLunrObserver.calls), 1);
      assert.equal(await page.evaluate(() => window.__algolia.started), 1);
      assert.equal(await page.evaluate(() => window.__algolia.renderCount), 1);
      assert.equal(await page.locator(".summary-title-link").count(), 1);
      assert.equal(
        await page.locator(".summary-title-link").getAttribute("href"),
        "/posts/lab-post/",
      );
      assert.deepEqual(pageErrors, []);
    },
    {
      page: {
        colorScheme: "light",
        initScripts: [observeLunr],
        routes: [
          {
            pattern: "https://cdn.jsdelivr.net/npm/algoliasearch@5.68.0/dist/algoliasearch.umd.js",
            handler: (route) =>
              route.fulfill({
                status: 200,
                contentType: "text/javascript; charset=utf-8",
                body: algoliasearchStub,
              }),
          },
          {
            pattern:
              "https://cdn.jsdelivr.net/npm/instantsearch.js@5.0.1/dist/instantsearch.production.min.js",
            handler: (route) =>
              route.fulfill({
                status: 200,
                contentType: "text/javascript; charset=utf-8",
                body: instantsearchStub,
              }),
          },
        ],
      },
    },
  );
});

async function queryPage(browserInstance, origin, pathName, term) {
  const session = await openPage(browserInstance, origin + pathName, {
    blockFonts: true,
    colorScheme: "light",
    initScripts: [observeLunr],
  });
  try {
    await session.page.locator("#search-input").focus();
    await session.page.locator("#search-input").fill(term);
    await session.page.press("#search-input", "Enter");
    await session.page.waitForFunction(
      () => document.querySelector("#search-results") !== null,
      null,
      { timeout: 15000 },
    );
    await session.page.waitForTimeout(120);
    const result = await session.page.evaluate(() => ({
      links: [...document.querySelectorAll(".summary-title-link")].map((link) =>
        link.getAttribute("href"),
      ),
      heading: document.querySelector("#search-results").textContent,
      calls: window.__memeLunrObserver.calls,
      pluginCount: window.__memeLunrObserver.plugins.length,
      isGerman: window.__memeLunrObserver.plugins[0] === window.lunr?.de,
    }));
    return {
      ...result,
      indexRequests: session.requests.filter((url) => url.endsWith("/search.json")),
    };
  } finally {
    await session.context.close();
  }
}

test("C: home and nested pages in a subpath request their own language index", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      multilingualOverride,
      quiet,
      `[params]
mainSections = ["posts"]
enableLunrSearch = true
enableDarkMode = false
`,
    ],
    baseURL: "http://127.0.0.1:1314/docs/",
    content: {
      "posts/lab-post.en.md":
        "---\ntitle: English lab\ndate: 2026-12-01\n---\nmodernization is searchable.\n",
      "posts/lab-post.de.md":
        "---\ntitle: Deutsches Labor\ndate: 2026-12-01\n---\nDie Häuser stehen hier. Modernisierung.\n",
    },
  });
  const server = await serve(site.publicDir, { basePath: "/docs" });
  try {
    for (const [lang, term, expectedLink] of [
      ["en", "modernization", "/docs/en/posts/lab-post/"],
      ["de", "Haus", "/docs/de/posts/lab-post/"],
    ]) {
      for (const pathName of [`/docs/${lang}/`, `/docs/${lang}/posts/lab-post/`]) {
        const result = await queryPage(browser, server.origin, pathName, term);
        assert.ok(
          result.links.includes(expectedLink),
          `${pathName} should find ${expectedLink}: ${JSON.stringify(result)}`,
        );
        assert.deepEqual(
          result.indexRequests,
          [`${server.origin}/docs/${lang}/search.json`],
          `${pathName} requests the ${lang} index`,
        );
        if (lang === "de") {
          assert.equal(result.calls, 1);
          assert.equal(result.pluginCount, 1);
          assert.equal(result.isGerman, true);
        }
      }
    }
  } finally {
    await server.close();
    site.cleanup();
  }
});

test("C: an unavailable search library leaves navigation and dark mode usable", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableLunrSearch = true
enableDarkMode = true
defaultTheme = "light"
overrideSystemPreferences = false
enableNavToggle = true
[params.lib]
host = "/"
[params.lib.path]
lunr = "vendor/missing-lunr.js"
`,
    ],
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors, responses, requests }) => {
      await page.waitForTimeout(250);
      assert.ok(
        responses.some(
          (response) => response.url.endsWith("/vendor/missing-lunr.js") && response.status === 404,
        ),
      );
      assert.equal(await page.evaluate(() => window.getCurrentTheme()), "light");
      await page.evaluate(() => document.getElementById("theme-switcher").click());
      await page.evaluate(() => document.getElementById("theme-switcher").click());
      await page.waitForTimeout(80);
      assert.equal(await page.evaluate(() => window.getCurrentTheme()), "dark");
      await page.evaluate(() => document.querySelector(".nav-toggle").click());
      await page.waitForTimeout(50);
      assert.equal(await page.locator("#nav-toggle").isChecked(), true);

      await page.locator("#search-input").focus();
      await page.fill("#search-input", "modernization");
      await page.press("#search-input", "Enter");
      await page.waitForTimeout(250);
      assert.ok(!requests.some((url) => url.endsWith("/search.json")));
      assert.equal(await page.locator("#search").getAttribute("data-running"), null);
      assert.equal(await page.locator("#search-results").count(), 0);
      assert.equal(await page.locator(".post-body").count(), 1);
      assert.ok(await page.locator('#menu a[href="/posts/"]').count());
      await Promise.all([
        page.waitForURL("**/posts/"),
        page.locator('#menu a[href="/posts/"]').click(),
      ]);
      assert.match(page.url(), /\/posts\/$/);
      assert.deepEqual(pageErrors, []);
    },
    { viewport: { width: 600, height: 800 }, page: { colorScheme: "light" } },
  );
});

function fediHash(values) {
  return new URLSearchParams(values).toString();
}

function fediSite() {
  return buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enablePostShare = true
displayPostShare = true
postShareItems = ["fediverse"]
fetchFediverseInstances = false
fedishareNodeinfoTimeout = 120
enableDarkMode = false
`,
    ],
  });
}

function fediRoutes(requests, navigations, respond) {
  return [
    {
      pattern: "https://**/*",
      handler: async (route) => {
        const url = route.request().url();
        const parsed = new URL(url);
        if (parsed.hostname.endsWith("googleapis.com") || parsed.hostname.endsWith("gstatic.com")) {
          return route.abort();
        }
        requests.push(url);
        const result = await respond(parsed);
        if (result === "navigation") {
          navigations.push(url);
          return route.fulfill({
            status: 200,
            contentType: "text/html; charset=utf-8",
            body: "<!doctype html><title>share target</title><p id='share-target'>ok</p>",
          });
        }
        if (result === undefined) {
          return route.abort();
        }
        return route.fulfill({
          status: result.status ?? 200,
          contentType: "application/json",
          body: JSON.stringify(result.body ?? {}),
        });
      },
    },
  ];
}

test("D: Fedishare prefills, remembers an instance and targets Mastodon with encoded text", async () => {
  const site = fediSite();
  const server = await serve(site.publicDir);
  let session;
  try {
    const values = {
      title: "Hello MemE",
      description: "A short description",
      url: "https://example.org/p/1",
    };
    const requests = [];
    const navigations = [];
    session = await openPage(browser, server.origin + "/fedishare.html#" + fediHash(values), {
      blockFonts: true,
      routes: fediRoutes(requests, navigations, async () => "navigation"),
    });
    const { page } = session;
    await page.waitForFunction(() => document.getElementById("instance") !== null);
    assert.equal(await page.inputValue("#title"), values.title);
    assert.equal(await page.inputValue("#description"), values.description);
    assert.equal(await page.inputValue("#url"), values.url);
    assert.equal(await page.locator("#submit").isDisabled(), true);
    assert.ok(
      await page
        .locator('#fediverse-domains option[data-project="mastodon"]')
        .evaluate((option) => option.value === "mastodon.social"),
    );

    await page.fill("#instance", "https://mastodon.social/@someone/some/path");
    await page.check("#rememberInstance");
    assert.equal(await page.locator("#submit").isEnabled(), true);
    const text = `${values.title}\n${values.description}\n${values.url}`;
    const expected = `https://mastodon.social/share?text=${encodeURIComponent(text)}`;
    await Promise.all([
      page.waitForURL("https://mastodon.social/**"),
      page.locator("#submit").click(),
    ]);
    assert.equal(navigations.at(-1), expected);
    assert.equal(await page.locator("#share-target").textContent(), "ok");

    // Returning to the share page shows the remembered instance and checkbox.
    await page.goto(server.origin + "/fedishare.html#" + fediHash(values), {
      waitUntil: "load",
    });
    assert.equal(await page.inputValue("#instance"), "mastodon.social");
    assert.equal(await page.isChecked("#rememberInstance"), true);
    assert.deepEqual(session.pageErrors, []);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }

  const truncationSite = fediSite();
  const truncationServer = await serve(truncationSite.publicDir);
  let truncationSession;
  try {
    const long = "x".repeat(300);
    const hash = fediHash({
      title: "Only title",
      description: long,
      url: "https://example.org/long",
    });
    truncationSession = await openPage(
      browser,
      truncationServer.origin + "/fedishare.html#" + hash,
      { blockFonts: true },
    );
    const description = await truncationSession.page.inputValue("#description");
    assert.equal(description.length, 250);
    assert.ok(description.endsWith("…"));
    assert.equal(description, "x".repeat(249) + "…");

    await truncationSession.page.goto(
      truncationServer.origin +
        "/fedishare.html?missing-description=1#" +
        fediHash({ title: "No description", url: "https://example.org/no-description" }),
      { waitUntil: "load" },
    );
    assert.equal(await truncationSession.page.inputValue("#title"), "No description");
    assert.equal(await truncationSession.page.inputValue("#description"), "");
    assert.equal(
      await truncationSession.page.inputValue("#url"),
      "https://example.org/no-description",
    );
    assert.deepEqual(truncationSession.pageErrors, []);
  } finally {
    await truncationSession?.context.close();
    await truncationServer.close();
    truncationSite.cleanup();
  }
});

test("D: Fedishare discovers software through NodeInfo and falls back on missing fields", async () => {
  const site = fediSite();
  const server = await serve(site.publicDir);
  const values = {
    title: "Discovery",
    description: "Find the software",
    url: "https://example.org/discovery",
  };
  const text = `${values.title}\n${values.description}\n${values.url}`;
  const encoded = encodeURIComponent(text);
  try {
    const scenarios = [
      {
        host: "social.example",
        wellKnown: {
          links: [
            {
              rel: "http://nodeinfo.diaspora.software/ns/schema/2.0",
              href: "https://social.example/nodeinfo/2.0",
            },
          ],
        },
        nodeInfo: { software: { name: "misskey" } },
        expected: `https://social.example/share?text=${encoded}`,
      },
      {
        host: "missing-links.example",
        wellKnown: { links: [] },
        nodeInfo: null,
        expected: `https://missing-links.example/share?text=${encoded}`,
      },
      {
        host: "missing-software.example",
        wellKnown: {
          links: [
            {
              rel: "http://nodeinfo.diaspora.software/ns/schema/2.1",
              href: "https://missing-software.example/nodeinfo/2.1",
            },
          ],
        },
        nodeInfo: { software: {} },
        expected: `https://missing-software.example/share?text=${encoded}`,
      },
    ];
    for (const scenario of scenarios) {
      const requests = [];
      const navigations = [];
      const session = await openPage(
        browser,
        server.origin + "/fedishare.html#" + fediHash(values),
        {
          blockFonts: true,
          routes: fediRoutes(requests, navigations, async (url) => {
            if (url.pathname === "/.well-known/nodeinfo") {
              return { body: scenario.wellKnown };
            }
            if (url.pathname === "/nodeinfo/2.0" || url.pathname === "/nodeinfo/2.1") {
              return { body: scenario.nodeInfo };
            }
            return "navigation";
          }),
        },
      );
      try {
        await session.page.fill("#instance", scenario.host);
        await Promise.all([
          session.page.waitForURL(`https://${scenario.host}/**`),
          session.page.locator("#submit").click(),
        ]);
        assert.equal(navigations.at(-1), scenario.expected, scenario.host);
        assert.ok(requests.some((url) => url === `https://${scenario.host}/.well-known/nodeinfo`));
        if (scenario.nodeInfo !== null) {
          assert.ok(requests.some((url) => url === scenario.wellKnown.links[0].href));
        }
        assert.deepEqual(session.pageErrors, [], scenario.host);
      } finally {
        await session.context.close();
      }
    }
  } finally {
    await server.close();
    site.cleanup();
  }
});

test("D: Fedishare NodeInfo timeout falls back to the Mastodon endpoint", async () => {
  const site = fediSite();
  const server = await serve(site.publicDir);
  const values = {
    title: "Timeout",
    description: "Slow NodeInfo",
    url: "https://example.org/timeout",
  };
  const text = `${values.title}\n${values.description}\n${values.url}`;
  const expected = `https://slow.example/share?text=${encodeURIComponent(text)}`;
  let session;
  try {
    const requests = [];
    const navigations = [];
    const routes = fediRoutes(requests, navigations, async (url) => {
      if (url.pathname === "/.well-known/nodeinfo") {
        await new Promise((resolve) => setTimeout(resolve, 800));
        return {
          body: {
            links: [
              {
                rel: "http://nodeinfo.diaspora.software/ns/schema/2.0",
                href: "https://slow.example/nodeinfo/2.0",
              },
            ],
          },
        };
      }
      return "navigation";
    });
    session = await openPage(browser, server.origin + "/fedishare.html#" + fediHash(values), {
      blockFonts: true,
      routes,
    });
    await session.page.fill("#instance", "slow.example");
    const started = Date.now();
    await Promise.all([
      session.page.waitForURL("https://slow.example/**"),
      session.page.locator("#submit").click(),
    ]);
    const elapsed = Date.now() - started;
    assert.equal(navigations.at(-1), expected);
    assert.ok(elapsed < 700, `timeout fallback took ${elapsed}ms`);
    assert.ok(requests.includes("https://slow.example/.well-known/nodeinfo"));
    assert.ok(
      !requests.includes("https://slow.example/nodeinfo/2.0"),
      "the nodeinfo document must not be requested after the aborted well-known call",
    );
    assert.deepEqual(session.pageErrors, []);
  } finally {
    await session?.context.close();
    await server.close();
    site.cleanup();
  }
});

function serviceWorkerSite({
  basePath = "/",
  environment = "production",
  enabled = true,
  staticFiles = {},
} = {}) {
  return buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableServiceWorker = ${enabled}
enableDarkMode = false
enableForceHTTPS = false
`,
    ],
    baseURL: `http://127.0.0.1:1314${basePath}`,
    environment,
    staticFiles,
  });
}

test("D: Service Worker registers at the root and a subpath without a content fingerprint", async () => {
  for (const variant of [
    { name: "root", basePath: "/", mount: "/" },
    { name: "subpath", basePath: "/docs/", mount: "/docs" },
  ]) {
    const site = serviceWorkerSite({ basePath: variant.basePath });
    const server = await serve(site.publicDir, { basePath: variant.mount });
    let session;
    try {
      assert.ok(site.exists("sw.js"));
      session = await openPage(browser, server.origin + variant.basePath + "posts/lab-post/", {
        blockFonts: true,
        colorScheme: "light",
      });
      const info = await session.page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        return {
          scope: registration.scope,
          active: registration.active?.scriptURL ?? null,
        };
      });
      assert.equal(info.scope, server.origin + variant.basePath, variant.name);
      assert.equal(info.active, server.origin + variant.basePath + "sw.js", variant.name);
      assert.ok(!/sw\.[0-9a-f]{16,}\.js$/.test(info.active), "sw.js is not fingerprinted");

      await session.page.reload({ waitUntil: "load" });
      await session.page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      assert.equal(
        await session.page.evaluate(() => navigator.serviceWorker.controller.scriptURL),
        server.origin + variant.basePath + "sw.js",
      );
      assert.deepEqual(session.pageErrors, []);
    } finally {
      await session?.context.close();
      await server.close();
      site.cleanup();
    }
  }
});

test("D: Service Worker is inactive outside production or when disabled", async () => {
  for (const variant of [
    { name: "development", environment: "development", enabled: true },
    { name: "disabled", environment: "production", enabled: false },
  ]) {
    const site = serviceWorkerSite({
      environment: variant.environment,
      enabled: variant.enabled,
    });
    const server = await serve(site.publicDir);
    let session;
    try {
      assert.ok(!site.exists("sw.js"), `${variant.name} should not emit sw.js`);
      const html = site.read("posts/lab-post/index.html");
      assert.ok(!html.includes("serviceWorker.register"), variant.name);
      session = await openPage(browser, server.origin + "/posts/lab-post/", {
        blockFonts: true,
        colorScheme: "light",
      });
      await session.page.waitForTimeout(300);
      assert.equal(
        await session.page.evaluate(async () => {
          const registrations = await navigator.serviceWorker.getRegistrations();
          return registrations.length;
        }),
        0,
        variant.name,
      );
      assert.deepEqual(session.pageErrors, []);
    } finally {
      await session?.context.close();
      await server.close();
      site.cleanup();
    }
  }
});

test("D: Worker cache serves updated data online, handles offline misses and upgrades", async () => {
  const site = serviceWorkerSite({ staticFiles: { "sw-data.txt": "version-1" } });
  const server = await serve(site.publicDir);
  let session;
  let serverClosed = false;
  try {
    session = await openPage(browser, server.origin + "/posts/lab-post/", {
      blockFonts: true,
      colorScheme: "light",
    });
    const { page } = session;
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.evaluate(() => {
      window.__controllerChanges = 0;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        window.__controllerChanges += 1;
      });
    });

    await session.context.route("https://cross.example/**", (route) =>
      route.fulfill({
        status: 200,
        headers: {
          "access-control-allow-origin": "*",
          "content-type": "text/plain; charset=utf-8",
        },
        body: "cross-origin-ok",
      }),
    );
    assert.equal(
      await page.evaluate(async () => {
        const response = await fetch("https://cross.example/sw-cross.txt");
        return response.text();
      }),
      "cross-origin-ok",
    );
    assert.ok(
      !(
        await page.evaluate(async () => {
          const cache = await caches.open("runtime");
          return (await cache.keys()).map((request) => request.url);
        })
      ).some((url) => url.startsWith("https://cross.example/")),
      "cross-origin requests bypass the runtime cache",
    );

    const readData = () =>
      page.evaluate(async () => {
        const response = await fetch("/sw-data.txt");
        return { status: response.status, body: await response.text() };
      });
    const cachedData = (cacheName = "runtime") =>
      page.evaluate(async (name) => {
        const cache = await caches.open(name);
        const response = await cache.match("/sw-data.txt");
        return response ? response.text() : null;
      }, cacheName);

    assert.deepEqual(await readData(), { status: 200, body: "version-1" });
    assert.equal(await cachedData(), "version-1");
    fs.writeFileSync(path.join(site.publicDir, "sw-data.txt"), "version-2", "utf8");
    assert.deepEqual(await readData(), { status: 200, body: "version-2" });
    await waitUntil(
      async () => (await cachedData()) === "version-2",
      5000,
      "runtime cache update to version-2",
    );

    const workerPath = path.join(site.publicDir, "sw.js");
    const workerSource = fs.readFileSync(workerPath, "utf8");
    assert.ok(workerSource.includes('"runtime"'));
    fs.writeFileSync(workerPath, workerSource.replace('"runtime"', '"runtime-upgraded"'), "utf8");
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration.update();
    });
    await page.waitForFunction(() => window.__controllerChanges >= 1, null, {
      timeout: 10000,
    });
    const upgraded = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return {
        active: registration.active?.scriptURL ?? null,
        scope: registration.scope,
        controller: navigator.serviceWorker.controller?.scriptURL ?? null,
      };
    });
    assert.deepEqual(upgraded, {
      active: server.origin + "/sw.js",
      scope: server.origin + "/",
      controller: server.origin + "/sw.js",
    });
    assert.deepEqual(await readData(), { status: 200, body: "version-2" });
    await waitUntil(
      async () => (await cachedData("runtime-upgraded")) === "version-2",
      5000,
      "upgraded runtime cache",
    );

    await server.close();
    serverClosed = true;
    assert.deepEqual(await readData(), { status: 200, body: "version-2" });
    const miss = await page.evaluate(async () => {
      const response = await fetch("/never-cached.txt");
      return { status: response.status, body: await response.text() };
    });
    assert.deepEqual(miss, {
      status: 503,
      body: "Offline and not cached",
    });
    assert.deepEqual(session.pageErrors, []);
  } finally {
    await session?.context.close();
    if (!serverClosed) {
      await server.close();
    }
    site.cleanup();
  }
});

const customScript = `
window.__customExecutions = (window.__customExecutions || 0) + 1;
window.__customTranslation = '{{ i18n "copied" }}';
window.__customTemplate = '{{ i18n "searchResultsTitle" (dict "Count" 2 "Term" "x") }}';
const __customThrottled = throttle(function (value) {
    window.__sharedValue = value;
    window.__sharedContextOk = this === window;
    window.__customDelay = delayTime;
}, delayTime);
window.__customThrottled = __customThrottled;
window.__customThrottledAtHead = typeof __customThrottled === "function";
window.__memeApiDelayAtHead = window.meme.delayTime;
document.addEventListener("DOMContentLoaded", function () {
    window.__customDom = document.querySelector(".post-body") !== null;
    window.__customDomRuns = (window.__customDomRuns || 0) + 1;
    window.__customThemeAtReady = getCurrentTheme();
    window.__customThrottled("custom-value");
});
`;

test("E: custom.js is templated, merged once and can use shared functions and DOM callbacks", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
mainSections = ["posts"]
enableDarkMode = true
defaultTheme = "light"
overrideSystemPreferences = false
`,
    ],
    extraFiles: { "assets/js/custom.js": customScript },
  });
  await withPage(
    site,
    "/posts/lab-post/",
    async ({ page, pageErrors, requests }) => {
      const state = await page.evaluate(() => ({
        executions: window.__customExecutions,
        translation: window.__customTranslation,
        template: window.__customTemplate,
        throttledAtHead: window.__customThrottledAtHead,
        apiDelay: window.__memeApiDelayAtHead,
        domRuns: window.__customDomRuns,
        dom: window.__customDom,
        themeAtReady: window.__customThemeAtReady,
        sharedValue: window.__sharedValue,
        sharedContextOk: window.__sharedContextOk,
        delay: window.__customDelay,
      }));
      assert.deepEqual(state, {
        executions: 1,
        translation: "Copied!",
        template: "Found 2 results for “x”",
        throttledAtHead: true,
        apiDelay: 420,
        domRuns: 1,
        dom: true,
        themeAtReady: "light",
        sharedValue: "custom-value",
        sharedContextOk: true,
        delay: 420,
      });
      assert.equal(requests.filter((url) => /\/js\/meme\.min\.[0-9a-f]+\.js$/.test(url)).length, 1);
      assert.ok(!requests.some((url) => url.includes("custom.js")));
      assert.ok(!requests.some((url) => url.includes("custom-rendered")));
      assert.deepEqual(pageErrors, []);
    },
    { page: { colorScheme: "light" } },
  );
});

test("E: an empty custom.js override keeps identical bytes and inline template overrides still run", async () => {
  const baseOptions = { config: readExampleConfig("en"), overrides: [quiet] };
  const base = buildSite(baseOptions);
  const empty = buildSite({
    ...baseOptions,
    extraFiles: { "assets/js/custom.js": "" },
  });
  try {
    const themeOf = (site) => {
      const html = site.read("posts/lab-post/index.html");
      return html.match(/\/js\/meme\.min\.[0-9a-f]{64}\.js/)[0];
    };
    const baseSource = themeOf(base);
    const emptySource = themeOf(empty);
    assert.equal(emptySource, baseSource);
    assert.ok(
      fs
        .readFileSync(path.join(empty.publicDir, emptySource.replace(/^\//, "")))
        .equals(fs.readFileSync(path.join(base.publicDir, baseSource.replace(/^\//, "")))),
    );
  } finally {
    base.cleanup();
    empty.cleanup();
  }

  const inline = buildSite({
    config: readExampleConfig("en"),
    overrides: [quiet],
    layouts: {
      "partials/custom/script.html": `<script>
window.__inlineRuns = (window.__inlineRuns || 0) + 1;
window.__inlineCopied = '{{ i18n "copied" }}';
</script>`,
    },
  });
  await withPage(inline, "/posts/lab-post/", async ({ page, pageErrors, requests }) => {
    assert.equal(await page.evaluate(() => window.__inlineRuns), 1);
    assert.equal(await page.evaluate(() => window.__inlineCopied), "Copied!");
    assert.equal(requests.filter((url) => /\/js\/meme\.min\.[0-9a-f]+\.js$/.test(url)).length, 1);
    assert.deepEqual(pageErrors, []);
  });
});

test("style parameters resolve through CSS custom properties and site overrides", async () => {
  const site = buildSite({
    config: readExampleConfig("en"),
    overrides: [
      quiet,
      `[params]
fontSize = 16
lineHeight = 2
duration = 0.5
postWidth = 42
listWidth = 42
primaryColorLight = "220, 90%, 56%"
`,
    ],
    content: {
      "posts/css-vars.md": `---
title: CSS Variables
date: 2025-01-01T00:00:00Z
---

## Heading

First paragraph.
`,
    },
    extraFiles: {
      "assets/scss/custom/_custom.scss": `:root { --duration: 0.8s; }
.custom-var-probe { color: var(--color-primary); }
`,
    },
  });
  await withPage(site, "/posts/css-vars/", async ({ page, pageErrors }) => {
    const result = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const drop = document.querySelector(".drop-cap");
      const anchor = document.querySelector(".anchor-link");
      const dropStyle = getComputedStyle(drop);
      const anchorStyle = getComputedStyle(anchor);
      const probe = document.createElement("div");
      probe.className = "custom-var-probe";
      const expected = document.createElement("div");
      expected.style.color = "hsl(220, 90%, 56%)";
      document.body.append(probe, expected);
      return {
        fontSize: root.getPropertyValue("--font-size").trim(),
        duration: root.getPropertyValue("--duration").trim(),
        primaryMatches: getComputedStyle(probe).color === getComputedStyle(expected).color,
        dropFontSize: dropStyle.fontSize,
        dropMarginRight: dropStyle.marginRight,
        dropMarginTop: dropStyle.marginTop,
        dropLineHeight: dropStyle.lineHeight,
        anchorTransition: anchorStyle.transitionDuration,
      };
    });
    assert.equal(result.fontSize, "16px");
    assert.equal(result.duration, "0.8s");
    assert.equal(result.primaryMatches, true);
    assert.equal(result.dropFontSize, "48px");
    assert.equal(result.dropMarginRight, "16px");
    assert.equal(result.dropMarginTop, "8px");
    assert.equal(result.dropLineHeight, "32px");
    assert.ok(result.anchorTransition.startsWith("0.4s"));
    assert.equal(await page.evaluate(() => matchMedia("(max-width: 752px)").matches), false);
    await page.setViewportSize({ width: 740, height: 900 });
    assert.equal(await page.evaluate(() => matchMedia("(max-width: 752px)").matches), true);
    assert.deepEqual(pageErrors, []);
  });
});
