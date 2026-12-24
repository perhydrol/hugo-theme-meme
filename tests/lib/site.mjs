// Local Hugo experiment helper for the MemE dependency modernization work.
// Requires a Hugo Extended binary; set HUGO_BIN when it is not on PATH.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
);

export function findHugo() {
    const candidates = [process.env.HUGO_BIN, "hugo"].filter(Boolean);
    for (const bin of candidates) {
        const result = spawnSync(bin, ["version"], { encoding: "utf8" });
        if (result.status === 0) {
            return bin;
        }
    }
    throw new Error("Hugo Extended was not found. Set HUGO_BIN or install `hugo` on PATH.");
}

export function hugoVersion(hugo = findHugo()) {
    const result = spawnSync(hugo, ["version"], { encoding: "utf8" });
    if (result.status !== 0) {
        throw new Error(result.stderr || result.stdout);
    }
    return result.stdout.trim();
}

export function readExampleConfig(name) {
    return fs.readFileSync(
        path.join(repoRoot, "config-examples", name, "config.toml"),
        "utf8",
    );
}

export function readLegacyConfig() {
    const original = fs.readFileSync(
        path.join(repoRoot, "tests", "fixtures", "legacy-en-config.toml"),
        "utf8",
    );
    // The fixture is kept as the original dependency-phase snapshot. Hugo 0.158
    // removed the top-level languageCode key, so adapt only that key when the
    // selected binary requires locale. The legacy dependency paths stay untouched.
    return original.replace(/^languageCode\s*=/m, "locale =");
}

export const labPost = [
    "---",
    'title: "Dependency Modernization Lab"',
    "date: 2026-12-01",
    "lastmod: 2026-12-02",
    "draft: false",
    'tags: ["test", "dependencies"]',
    'categories: ["Lab"]',
    "---",
    "",
    "A plain paragraph with an image.",
    "",
    "![Sample](/images/sample.png)",
    "",
    "Inline math $E = mc^2$ and display:",
    "",
    "$$",
    "\\int_0^1 x^2 \\, dx = \\frac{1}{3}",
    "$$",
    "",
    "Chemistry: $\\ce{H2O}$ and invalid $\\unknowncommand{x}$ plus after-error $a^2+b^2=c^2$.",
    "",
    "A character missing from KaTeX fonts: $\\text{漢字}$.",
    "",
    "Search words: modernization dependency café naïve Straße Häuser 検索 テスト.",
    "",
    "```js",
    "const answer = 42;",
    "```",
    "",
].join("\n");

export function createSite({
    config,
    overrides = [],
    content = { "posts/lab-post.md": labPost },
    staticFiles = {},
    staticDirs = {},
    data = {},
    layouts = {},
    extraFiles = {},
    themePatches = null,
    baseURL = "http://127.0.0.1:1314/",
    environment = "production",
} = {}) {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), "meme-lab-"));
    const publicDir = path.join(siteDir, "public");

    writeFile(path.join(siteDir, "hugo.toml"), config);
    overrides.forEach((text, index) =>
        writeFile(path.join(siteDir, `override-${index}.toml`), text),
    );
    for (const [name, body] of Object.entries(content)) {
        writeFile(path.join(siteDir, "content", name), body);
    }
    for (const [name, body] of Object.entries(staticFiles)) {
        writeFile(path.join(siteDir, "static", name), body);
    }
    for (const [name, sourceDir] of Object.entries(staticDirs)) {
        fs.cpSync(sourceDir, path.join(siteDir, "static", name), { recursive: true });
    }
    for (const [name, body] of Object.entries(data)) {
        writeFile(path.join(siteDir, "data", name), body);
    }
    for (const [name, body] of Object.entries(layouts)) {
        writeFile(path.join(siteDir, "layouts", name), body);
    }
    for (const [name, body] of Object.entries(extraFiles)) {
        writeFile(path.join(siteDir, name), body);
    }

    const themeLink = path.join(siteDir, "themes", "meme");
    fs.mkdirSync(path.dirname(themeLink), { recursive: true });
    if (themePatches) {
        fs.cpSync(repoRoot, themeLink, {
            recursive: true,
            filter(source) {
                const relative = path.relative(repoRoot, source).replaceAll("\\", "/");
                return !(
                    relative === ".git" ||
                    relative.startsWith(".git/") ||
                    relative === "node_modules" ||
                    relative.startsWith("node_modules/") ||
                    relative === "tests" ||
                    relative.startsWith("tests/") ||
                    relative === "doc" ||
                    relative.startsWith("doc/") ||
                    relative === "docs" ||
                    relative.startsWith("docs/")
                );
            },
        });
        for (const [relative, contents] of Object.entries(themePatches)) {
            const target = path.join(themeLink, relative);
            if (contents === null) {
                fs.rmSync(target, { recursive: true, force: true });
            } else {
                writeFile(target, contents);
            }
        }
    } else {
        fs.symlinkSync(repoRoot, themeLink, process.platform === "win32" ? "junction" : "dir");
    }

    if (!/^\s*theme\s*=/m.test(config)) {
        fs.appendFileSync(path.join(siteDir, "hugo.toml"), '\ntheme = "meme"\n');
    }

    const configNames = ["hugo.toml", ...overrides.map((_, index) => `override-${index}.toml`)];
    const hugo = findHugo();
    const args = [
        "build",
        "--source",
        siteDir,
        "--destination",
        publicDir,
        "--config",
        configNames.join(","),
        "--baseURL",
        baseURL,
        "--environment",
        environment,
        "--gc",
        "--cleanDestinationDir",
        "--logLevel",
        "warn",
        ...(process.env.HUGO_EXTRA_ARGS ? process.env.HUGO_EXTRA_ARGS.split(" ") : []),
    ];
    const run = () =>
        spawnSync(hugo, args, {
            cwd: siteDir,
            encoding: "utf8",
            timeout: 180_000,
            maxBuffer: 20 * 1024 * 1024,
        });
    let result = run();

    const site = {
        siteDir,
        publicDir,
        status: result.status,
        stdout: result.stdout ?? "",
        stderr: result.stderr ?? "",
        args,
        rebuild() {
            result = run();
            site.status = result.status;
            site.stdout = result.stdout ?? "";
            site.stderr = result.stderr ?? "";
            return site;
        },
        read(relativePath) {
            return fs.readFileSync(path.join(publicDir, relativePath), "utf8");
        },
        writeSource(relativePath, contents) {
            writeFile(path.join(siteDir, relativePath), contents);
        },
        exists(relativePath) {
            return fs.existsSync(path.join(publicDir, relativePath));
        },
        files() {
            return walk(publicDir).map((file) => path.relative(publicDir, file));
        },
        text() {
            return walk(publicDir)
                .filter((file) => /\.(?:html|js|json|xml)$/.test(file))
                .map((file) => fs.readFileSync(file, "utf8"))
                .join("\n");
        },
        cleanup() {
            fs.rmSync(siteDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
        },
    };
    return site;
}

export function buildSite(options = {}) {
    const site = createSite(options);
    if (site.status !== 0) {
        const output = `${site.stdout}\n${site.stderr}`;
        throw new Error(`Hugo build failed (${site.status}):\n${output}`);
    }
    return site;
}

/** URLs emitted by Hugo templates or built JavaScript, including JS-escaped slashes. */
export function dependencyUrls(site) {
    const text = site.text().replace(/\\\//g, "/");
    const urls = new Set();
    for (const match of text.matchAll(/https?:\/\/[^\s"'<>\\]+/g)) {
        let url = match[0].replace(/&amp;/g, "&").replace(/\\u0026/g, "&");
        url = url.replace(/[),;]+$/, "");
        if (
            url.includes("cdn.jsdelivr.net") ||
            url.includes("/npm/") ||
            url.includes("giscus.app") ||
            url.includes("utteranc.es") ||
            url.includes("busuanzi.ibruce") ||
            url.includes("example.test")
        ) {
            urls.add(url);
        }
    }
    return [...urls].sort();
}

export function assertBuildOk(site) {
    if (site.status !== 0) {
        throw new Error(`Hugo build failed (${site.status}):\n${site.stdout}\n${site.stderr}`);
    }
}

function writeFile(filename, contents) {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, contents, "utf8");
}

function walk(dir) {
    if (!fs.existsSync(dir)) return [];
    const files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...walk(full));
        } else if (entry.isFile()) {
            files.push(full);
        }
    }
    return files;
}
