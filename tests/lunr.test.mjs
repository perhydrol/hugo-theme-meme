import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildSite, readExampleConfig, readLegacyConfig, repoRoot } from "./lib/site.mjs";
import { ensurePackage } from "./lib/packages.mjs";

const SUPPORTED = [
    "ar", "da", "de", "du", "es", "fi", "fr", "hu", "it",
    "ja", "nl", "no", "pt", "ro", "ru", "sv", "tr", "vi",
];

const searchOverride = `[params]
mainSections = ["posts"]
enableLunrSearch = true
enableMediumZoom = false
enableInstantPage = false
enableComments = false
enablePostShare = false
enableCopy = false
enableKaTeX = false
enableMathJax = false
enableMermaid = false
enableAlgoliaSearch = false
`;

function languageConfig(lang) {
    return `defaultContentLanguage = ${JSON.stringify(lang)}
languageCode = ${JSON.stringify(lang)}
hasCJKLanguage = true
${searchOverride}`;
}

function scriptSources(site) {
    const html = site.read("posts/lab-post/index.html");
    return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]);
}

function lunrAssetSources(site) {
    return scriptSources(site).filter((url) => /lunr|tinyseg/.test(url));
}

function bundledLanguage(site) {
    const js = site.files()
        .filter((file) => file.endsWith(".js") && file.includes("meme"))
        .map((file) => site.read(file))
        .join("\n");
    const match = js.match(/lunr\(function\(\)\{const (\w+)="([^"]*)";\1!="en"&&lunr\.hasOwnProperty\(\1\)/);
    return match?.[2] ?? (/"([^"]*)"/.exec("")?.[1]);
}

test("lunr-languages 1.24.0 keeps Lunr 2.3.9 and ships every supported language file", async (t) => {
    const manifest = fs.readFileSync(path.join(repoRoot, "data", "dependencies.toml"), "utf8");
    assert.match(manifest, /\[meme\.npm\.lunr\]\s*\n\s*version = "2\.3\.9"/);
    assert.match(manifest, /\[meme\.npm\.lunr-languages\]\s*\n\s*version = "1\.24\.0"/);

    let packageDir;
    try {
        packageDir = await ensurePackage("lunr-languages", "1.24.0");
    } catch (error) {
        t.skip(`could not cache lunr-languages@1.24.0: ${error.message}`);
        return;
    }
    for (const file of ["tinyseg.js", "min/lunr.stemmer.support.min.js", ...SUPPORTED.map((lang) => `min/lunr.${lang}.min.js`)]) {
        assert.ok(fs.existsSync(path.join(packageDir, file)), `missing release file: ${file}`);
    }
});

test("English uses only the Lunr core and its default pipeline", () => {
    const site = buildSite({ config: readExampleConfig("en"), overrides: [searchOverride] });
    try {
        const assets = lunrAssetSources(site);
        assert.deepEqual(assets, ["https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js"]);
        assert.equal(bundledLanguage(site), "en");
        assert.ok(!/isn't supported by lunr/.test(site.stderr));
    } finally {
        site.cleanup();
    }
});

test("German, including a regional code, selects lunr.de and its stemmer", () => {
    for (const lang of ["de", "de-de"]) {
        const site = buildSite({
            config: readExampleConfig("en"),
            overrides: [languageConfig(lang)],
        });
        try {
            assert.deepEqual(lunrAssetSources(site), [
                "https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js",
                "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/min/lunr.stemmer.support.min.js",
                "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/min/lunr.de.min.js",
            ]);
            assert.equal(bundledLanguage(site), "de");
            assert.ok(!/isn't supported by lunr/.test(site.stderr));
        } finally {
            site.cleanup();
        }
    }
});

test("Japanese loads tinyseg and stemmer support before lunr.ja", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [languageConfig("ja")],
    });
    try {
        assert.deepEqual(lunrAssetSources(site), [
            "https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js",
            "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/tinyseg.js",
            "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/min/lunr.stemmer.support.min.js",
            "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/min/lunr.ja.min.js",
        ]);
        assert.equal(bundledLanguage(site), "ja");
    } finally {
        site.cleanup();
    }
});

test("pt-br uses lunr.pt (not a nonexistent lunr.pt-br file) in both places", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [languageConfig("pt-br")],
    });
    try {
        assert.deepEqual(lunrAssetSources(site), [
            "https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js",
            "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/min/lunr.stemmer.support.min.js",
            "https://cdn.jsdelivr.net/npm/lunr-languages@1.24.0/min/lunr.pt.min.js",
        ]);
        assert.equal(bundledLanguage(site), "pt");
        assert.ok(!site.text().includes("lunr.pt-br.min.js"));
    } finally {
        site.cleanup();
    }
});

test("unsupported languages and Chinese fall back without loading a language file", () => {
    for (const [lang, base] of [["eo", "eo"], ["zh-cn", "zh"]]) {
        const site = buildSite({
            config: readExampleConfig("en"),
            overrides: [languageConfig(lang)],
        });
        try {
            assert.deepEqual(lunrAssetSources(site), [
                "https://cdn.jsdelivr.net/npm/lunr@2.3.9/lunr.min.js",
            ]);
            assert.equal(bundledLanguage(site), base);
            assert.match(site.stderr, new RegExp(`The site language "${lang}" isn't supported by lunr`));
            assert.ok(!site.text().includes(`lunr.${base}`));
        } finally {
            site.cleanup();
        }
    }
});

test("an existing explicit lunr_lang path override is still honoured on a German site", () => {
    const site = buildSite({
        config: readLegacyConfig(),
        overrides: ['defaultContentLanguage = "de"\nlanguageCode = "de"\n'],
    });
    try {
        const assets = lunrAssetSources(site);
        assert.ok(assets.some((url) => url.endsWith("/lunr-languages@1.4.0/min/lunr.de.min.js")));
        assert.ok(!assets.some((url) => url.includes("/lunr-languages@1.24.0/")));
        assert.equal(bundledLanguage(site), "de");
    } finally {
        site.cleanup();
    }
});
