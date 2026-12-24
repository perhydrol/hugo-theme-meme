// Capture script delivery metrics for the four TypeScript migration sample sites.
// Usage: node migration-report.mjs [output.json]
// Requires HUGO_BIN (Hugo Extended, or standard Hugo 0.173+ with Dart Sass).
import fs from "node:fs";
import path from "node:path";
import { buildSite, findHugo, hugoVersion } from "./lib/site.mjs";
import { migrationCases } from "./lib/migration-sites.mjs";

function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
    });
}

function inventory(site, htmlPath) {
    const html = site.read(htmlPath);
    const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)].map((match) => {
        const attrs = match[1];
        const src = /\bsrc="([^"]*)"/i.exec(attrs)?.[1] ?? null;
        return {
            src,
            type: /\btype="([^"]*)"/i.exec(attrs)?.[1] ?? null,
            defer: /\bdefer\b/i.test(attrs),
            integrity: /\bintegrity="([^"]*)"/i.exec(attrs)?.[1] ?? null,
        };
    });
    const files = walk(site.publicDir).map((file) => {
        const rel = path.relative(site.publicDir, file).replaceAll("\\", "/");
        const stat = fs.statSync(file);
        return { path: rel, bytes: stat.size };
    });
    return {
        scripts,
        javascript: files.filter((file) => file.path.endsWith(".js")),
        styles: files.filter((file) => file.path.endsWith(".css")),
        totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    };
}

const results = [];
for (const sample of migrationCases()) {
    const site = buildSite(sample);
    try {
        const language = sample.name === "multilingual-subpath" ? "en" : null;
        const htmlPath = language
            ? `${language}/posts/lab-post/index.html`
            : "posts/lab-post/index.html";
        results.push({
            name: sample.name,
            baseURL: sample.baseURL,
            htmlPath,
            ...inventory(site, htmlPath),
        });
    } finally {
        site.cleanup();
    }
}

const report = {
    capturedAt: new Date().toISOString(),
    hugo: hugoVersion(findHugo()),
    node: process.version,
    cases: results,
};
const output = JSON.stringify(report, null, 2);
if (process.argv[2]) {
    fs.writeFileSync(path.resolve(process.argv[2]), `${output}\n`, "utf8");
}
console.log(output);
