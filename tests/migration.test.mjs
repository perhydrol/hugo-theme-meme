import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
    buildSite,
    createSite,
    readExampleConfig,
    repoRoot,
} from "./lib/site.mjs";
import {
    allOffOverride,
    migrationCases,
    multilingualOverride,
} from "./lib/migration-sites.mjs";

const MIGRATED_ENTRIES = [
    "algolia-search",
    "back-to-top",
    "comments",
    "copy",
    "dark-mode",
    "fedishare",
    "force-https",
    "header",
    "lunr-search",
    "main",
    "multilingual",
    "nav-toggle",
    "sw",
];

function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
    });
}

function normalize(value) {
    return value.replaceAll("\\", "/");
}

function parseAttributes(raw) {
    const attributes = {};
    for (const match of raw.matchAll(/([\w:-]+)(?:\s*=\s*"([^"]*)")?/g)) {
        attributes[match[1]] = match[2] ?? "";
    }
    return attributes;
}

function tags(html, name) {
    const expression = new RegExp(`<${name}\\b([^>]*)>`, "gi");
    return [...html.matchAll(expression)].map((match) => parseAttributes(match[1]));
}

function sourceTags(site, htmlPath) {
    return tags(site.read(htmlPath), "script").filter((tag) => tag.src);
}

function themeSource(site, htmlPath) {
    const matches = sourceTags(site, htmlPath).filter((tag) =>
        /\/js\/meme\.min(?:\.[0-9a-f]+)?\.js$/.test(tag.src),
    );
    assert.equal(matches.length, 1, "one final theme bundle should be referenced");
    return matches[0];
}

function urlToPublic(url, basePath = "/") {
    const pathname = decodeURIComponent(new URL(url, "http://local").pathname);
    const mount = basePath.endsWith("/") ? basePath : `${basePath}/`;
    const relative = pathname.startsWith(mount)
        ? pathname.slice(mount.length)
        : pathname.replace(/^\/+/, "");
    return relative;
}

function readUrl(site, url, basePath = "/") {
    return site.read(urlToPublic(url, basePath));
}

function readUrlBytes(site, url, basePath = "/") {
    return fs.readFileSync(path.join(site.publicDir, urlToPublic(url, basePath)));
}

function javascriptFiles(site) {
    return site
        .files()
        .map(normalize)
        .filter((file) => file.endsWith(".js"));
}

function localizedBundle(site, language) {
    const matches = javascriptFiles(site).filter((file) =>
        file.startsWith(`${language}/js/meme.min.`),
    );
    assert.equal(matches.length, 1, `one ${language} theme bundle should be emitted`);
    return {
        path: matches[0],
        content: fs.readFileSync(path.join(site.publicDir, matches[0])),
    };
}

test("all theme-owned JavaScript entries are typed modules with no template markers", () => {
    const topLevel = fs
        .readdirSync(path.join(repoRoot, "assets", "ts"), { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
        .map((entry) => entry.name.replace(/\.ts$/, ""))
        .sort();
    assert.deepEqual(topLevel, [...MIGRATED_ENTRIES].sort());

    const legacy = fs.readdirSync(path.join(repoRoot, "assets", "js"));
    assert.deepEqual(legacy, ["custom.js"], "only the user-owned custom.js remains");

    for (const file of walk(path.join(repoRoot, "assets", "ts"))) {
        const source = fs.readFileSync(file, "utf8");
        assert.ok(!source.includes("{{"), `${file} contains a Go template opening marker`);
        assert.ok(!source.includes("}}"), `${file} contains a Go template closing marker`);
    }
});

test("default output has one fingerprinted main bundle and no intermediate or stale entries", () => {
    const site = buildSite(migrationCases()[0]);
    try {
        const htmlPath = "posts/lab-post/index.html";
        const tagsWithSource = sourceTags(site, htmlPath);
        const sources = tagsWithSource.map((tag) => tag.src);
        assert.match(sources[0], /lunr@2\.3\.9\/lunr\.min\.js$/);
        assert.match(sources[1], /^\/js\/meme\.min\.[0-9a-f]{64}\.js$/);
        assert.match(sources[2], /qrcode-generator@2\.0\.4\/dist\/qrcode\.js$/);
        assert.match(sources[3], /medium-zoom@1\.1\.2\/dist\/medium-zoom\.min\.js$/);
        assert.match(sources[4], /instant\.page@5\.2\.0\/instantpage\.js$/);
        assert.equal(tagsWithSource[0].defer, "");
        assert.ok(!("defer" in tagsWithSource[1]), "theme entry stays a classic synchronous script");
        assert.equal(tagsWithSource[4].type, "module");

        const jsFiles = javascriptFiles(site);
        assert.equal(jsFiles.length, 2);
        assert.ok(jsFiles.some((file) => /^js\/meme\.min\.[0-9a-f]{64}\.js$/.test(file)));
        assert.ok(jsFiles.some((file) => /^js\/fedishare\.min\.[0-9a-f]{64}\.js$/.test(file)));
        for (const intermediate of ["meme.build", "custom-rendered", "separator"]) {
            assert.ok(!jsFiles.some((file) => file.includes(intermediate)));
        }

        const text = site.text();
        for (const entry of MIGRATED_ENTRIES) {
            if (entry === "sw" || entry === "fedishare") continue;
            assert.ok(
                !text.includes(`js/${entry}.js`),
                `generated output still references legacy js/${entry}.js`,
            );
        }
        assert.ok(!text.includes("custom-rendered.js"));
        assert.ok(!text.includes("meme.build.js"));
    } finally {
        site.cleanup();
    }
});

test("compiled feature branches remove disabled modules and whitelist runtime parameters", () => {
    const secret = "DO_NOT_SERIALIZE_THIS_SITE_PARAMETER";
    const mega = {
        config: readExampleConfig("en"),
        overrides: [
            multilingualOverride,
            `[params]
enableAlgoliaSearch = true
algoliaAppId = "mega-app"
algoliaApiKey = "mega-key"
algoliaIndexName = "mega-index"
enableComments = true
enableForceHTTPS = true
secretNotForBrowser = "${secret}"
`,
        ],
        baseURL: "http://force.example.test/docs/",
    };
    const markers = [
        { parameter: "enableForceHTTPS", marker: "force.example.test" },
        { parameter: "enableHeader", marker: "--header-height" },
        { parameter: "enableNavToggle", marker: "nav-toggle-inner" },
        { parameter: "enableBackToTopAutoHide", marker: "back-to-top" },
        { parameter: "enableDarkMode", marker: "prefers-color-scheme: dark" },
        { parameter: "enableLangToggle", marker: "lang-switcher" },
        { parameter: "enableCopy", marker: "clipboard-polyfill" },
        { parameter: "enableComments", marker: "Could not initialize comments" },
        { parameter: "enableLunrSearch", marker: "Lunr is not available" },
        { parameter: "enableAlgoliaSearch", marker: "InstantSearch is not available" },
    ];

    const full = buildSite(mega);
    try {
        const source = themeSource(full, "en/posts/lab-post/index.html").src;
        const bundle = readUrl(full, source, "/docs/");
        for (const { marker } of markers) {
            assert.ok(bundle.includes(marker), `enabled bundle is missing ${marker}`);
        }
        assert.ok(bundle.includes("mega-key"));
        assert.ok(!bundle.includes(secret), "unrelated site parameters must not be serialized");
        assert.ok(!full.text().includes(secret));
    } finally {
        full.cleanup();
    }

    for (const { parameter, marker } of markers) {
        const site = buildSite({
            ...mega,
            overrides: [...mega.overrides, `[params]\n${parameter} = false\n`],
        });
        try {
            const source = themeSource(site, "en/posts/lab-post/index.html").src;
            const bundle = readUrl(site, source, "/docs/");
            assert.ok(
                !bundle.includes(marker),
                `${parameter}=false still emitted the module marker ${marker}`,
            );
            assert.ok(!bundle.includes(secret));
        } finally {
            site.cleanup();
        }
    }

    const allOff = buildSite(migrationCases()[1]);
    try {
        const source = themeSource(allOff, "posts/lab-post/index.html").src;
        const bundle = readUrl(allOff, source);
        for (const { marker } of markers) {
            assert.ok(!bundle.includes(marker), `all-off bundle retained ${marker}`);
        }
        assert.ok(!bundle.includes("instantsearch"));
        assert.ok(!bundle.includes("lunr"));
        assert.ok(bundle.includes("window.meme"));
    } finally {
        allOff.cleanup();
    }
});

test("fingerprint and SRI combinations cover final published bytes", () => {
    for (const fingerprint of [false, true]) {
        for (const sri of [false, true]) {
            const site = buildSite({
                config: readExampleConfig("en"),
                overrides: [
                    allOffOverride,
                    `[params]
enableFingerprint = ${fingerprint}
enableSRI = ${sri}
`,
                ],
            });
            try {
                const html = site.read("posts/lab-post/index.html");
                const localScripts = tags(html, "script").filter(
                    (tag) => tag.src?.startsWith("/js/meme.min"),
                );
                const localStyles = tags(html, "link").filter(
                    (tag) => tag.rel === "stylesheet" && tag.href?.startsWith("/css/meme.min"),
                );
                assert.equal(localScripts.length, 1);
                assert.equal(localStyles.length, 1);
                for (const asset of [...localScripts, ...localStyles.map((tag) => ({ ...tag, src: tag.href }))]) {
                    const basename = asset.src.split("/").pop();
                    if (fingerprint) {
                        assert.match(basename, /^meme\.min\.[0-9a-f]{64}\.(?:js|css)$/);
                    } else {
                        assert.match(basename, /^meme\.min\.(?:js|css)$/);
                    }
                    const bytes = readUrlBytes(site, asset.src);
                    const expectedHash = crypto.createHash("sha256").update(bytes).digest("hex");
                    if (sri && fingerprint) {
                        const integrity = asset.integrity
                            .replaceAll("&#43;", "+")
                            .replaceAll("&amp;", "&");
                        const [algorithm, digest] = integrity.split("-", 2);
                        const expectedIntegrity = `${algorithm}-${crypto
                            .createHash(algorithm)
                            .update(bytes)
                            .digest("base64")}`;
                        assert.equal(integrity, expectedIntegrity);
                        assert.ok(basename.includes(expectedHash));
                    } else {
                        assert.ok(!("integrity" in asset));
                        if (fingerprint) {
                            assert.ok(basename.includes(expectedHash));
                        }
                    }
                }
            } finally {
                site.cleanup();
            }
        }
    }
});

test("incremental rebuild changes only the edited language and matches a fresh build", () => {
    const config = readExampleConfig("en");
    const overrides = [multilingualOverride];
    const baseURL = "http://127.0.0.1:1314/docs/";
    const translations = (copy, copied) => `[copy]
other = ${JSON.stringify(copy)}
[copied]
other = ${JSON.stringify(copied)}
`;
    const before = {
        "i18n/en.toml": translations("Copy EN one", "Copied EN one"),
        "i18n/de.toml": translations("Kopieren DE eins", "Kopiert DE eins"),
    };
    const after = {
        ...before,
        "i18n/en.toml": translations("Copy EN two", "Copied EN two"),
    };

    const site = createSite({ config, overrides, baseURL, extraFiles: before });
    let fresh;
    try {
        assert.equal(site.status, 0, `${site.stdout}\n${site.stderr}`);
        const enBefore = localizedBundle(site, "en");
        const deBefore = localizedBundle(site, "de");
        assert.match(enBefore.content.toString("utf8"), /Copy EN one/);
        assert.match(deBefore.content.toString("utf8"), /Kopieren DE eins/);
        assert.ok(!enBefore.content.toString("utf8").includes("Kopieren DE eins"));
        assert.ok(!deBefore.content.toString("utf8").includes("Copy EN one"));

        site.writeSource("i18n/en.toml", after["i18n/en.toml"]);
        site.rebuild();
        assert.equal(site.status, 0, `${site.stdout}\n${site.stderr}`);
        const enAfter = localizedBundle(site, "en");
        const deAfter = localizedBundle(site, "de");
        assert.notEqual(enAfter.path, enBefore.path);
        assert.match(enAfter.content.toString("utf8"), /Copy EN two/);
        assert.ok(!enAfter.content.toString("utf8").includes("Copy EN one"));
        assert.equal(deAfter.path, deBefore.path);
        assert.ok(deAfter.content.equals(deBefore.content), "German bytes changed after editing English");

        fresh = buildSite({ config, overrides, baseURL, extraFiles: after });
        const enFresh = localizedBundle(fresh, "en");
        const deFresh = localizedBundle(fresh, "de");
        assert.equal(enFresh.path, enAfter.path);
        assert.ok(enFresh.content.equals(enAfter.content));
        assert.equal(deFresh.path, deAfter.path);
        assert.ok(deFresh.content.equals(deAfter.content));
    } finally {
        fresh?.cleanup();
        site.cleanup();
    }
});

test("example configs and production-only standalone entries build non-empty assets", () => {
    for (const language of ["en", "zh-cn", "zh-tw"]) {
        const site = buildSite({ config: readExampleConfig(language) });
        try {
            const htmlPath = "posts/lab-post/index.html";
            const main = themeSource(site, htmlPath);
            assert.ok(readUrlBytes(site, main.src).length > 1000);
            const css = tags(site.read(htmlPath), "link").find(
                (tag) => tag.rel === "stylesheet" && tag.href?.endsWith(".css"),
            );
            assert.ok(css);
            assert.ok(readUrlBytes(site, css.href).length > 10000);
        } finally {
            site.cleanup();
        }
    }

    const production = buildSite(migrationCases()[2]);
    try {
        const html = production.read("posts/lab-post/index.html");
        const source = themeSource(production, "posts/lab-post/index.html").src;
        assert.ok(tags(html, "script").some((tag) => tag.src === source));
        assert.ok(production.exists("sw.js"));
        assert.ok(fs.statSync(path.join(production.publicDir, "sw.js")).size > 100);
        assert.match(
            production.read("posts/lab-post/index.html"),
            /serviceWorker\.register\('\\?\/sw\.js'\)/,
        );
        const shareFile = fs
            .readdirSync(path.join(production.publicDir, "js"))
            .find((name) => name.startsWith("fedishare.min."));
        assert.ok(shareFile);
        const share = production.read(`js/${shareFile}`);
        assert.ok(share.length > 500);
    } finally {
        production.cleanup();
    }
});
