// Small local browser-test harness: static server + Playwright (system Chrome/Chromium).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
};

export function serve(publicDir, { basePath = "/", port = 0, headers = {} } = {}) {
    const mount = `/${basePath.replace(/^\/+|\/+$/g, "")}`;
    const server = http.createServer((request, response) => {
        let pathname;
        try {
            pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
        } catch {
            response.writeHead(400).end();
            return;
        }
        if (mount !== "/") {
            if (pathname === mount) {
                response.writeHead(302, { location: `${mount}/${request.url.slice(pathname.length)}` }).end();
                return;
            }
            if (!pathname.startsWith(`${mount}/`)) {
                response.writeHead(404).end("not found");
                return;
            }
            pathname = pathname.slice(mount.length);
        }
        let filename = path.join(publicDir, pathname);
        if (pathname.endsWith("/")) filename = path.join(filename, "index.html");
        if (!filename.startsWith(path.resolve(publicDir))) {
            response.writeHead(403).end();
            return;
        }
        if (!fs.existsSync(filename) || !fs.statSync(filename).isFile()) {
            response.writeHead(404).end("not found");
            return;
        }
        response.writeHead(200, {
            "content-type": MIME[path.extname(filename)] || "application/octet-stream",
            "cache-control": "no-store",
            ...headers,
        });
        fs.createReadStream(filename).pipe(response);
    });
    return new Promise((resolve) => {
        server.listen(port, "127.0.0.1", () => {
            const { port } = server.address();
            resolve({
                origin: `http://127.0.0.1:${port}`,
                port,
                close: () =>
                    new Promise((done) => {
                        server.close(() => done());
                        server.closeAllConnections?.();
                    }),
            });
        });
    });
}

function candidateBrowserPaths() {
    return [
        process.env.CHROME_BIN,
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].filter(Boolean);
}

export async function launchBrowser() {
    let lastError;
    for (const executablePath of candidateBrowserPaths()) {
        if (!fs.existsSync(executablePath)) continue;
        try {
            const browser = await chromium.launch({ executablePath, headless: true });
            return { browser, executablePath };
        } catch (error) {
            lastError = error;
        }
    }
    // Playwright-managed Chromium fallback.
    try {
        const browser = await chromium.launch({ headless: true });
        return { browser, executablePath: undefined };
    } catch (error) {
        throw new Error(
            `Could not launch a Chromium browser. Set CHROME_BIN. ${lastError ?? error}`,
        );
    }
}

export async function openPage(
    browser,
    url,
    {
        viewport,
        blockFonts = false,
        initScripts = [],
        routes = [],
        ...contextOptions
    } = {},
) {
    const context = await browser.newContext({ viewport, ...contextOptions });
    for (const script of initScripts) {
        await context.addInitScript({ content: script });
    }
    for (const { pattern, handler } of routes) {
        await context.route(pattern, handler);
    }
    if (blockFonts) {
        await context.route(/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//, (route) => route.abort());
    }
    const page = await context.newPage();
    const consoleMessages = [];
    const pageErrors = [];
    const requests = [];
    const failures = [];
    const responses = [];
    page.on("console", (message) => consoleMessages.push({ type: message.type(), text: message.text() }));
    page.on("pageerror", (error) => pageErrors.push(String(error)));
    page.on("request", (request) => requests.push(request.url()));
    page.on("requestfailed", (request) => failures.push({ url: request.url(), error: request.failure()?.errorText }));
    page.on("response", (response) => responses.push({ url: response.url(), status: response.status() }));
    await page.goto(url, { waitUntil: "load" });
    return { context, page, consoleMessages, pageErrors, requests, failures, responses };
}
