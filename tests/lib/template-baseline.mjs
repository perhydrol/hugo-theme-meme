// Structural baseline for rendered template output. The snapshot stores parsed
// HTML metadata/structure, parsed JSON, parsed XML and generated asset digests
// instead of raw files, so failures point at one representation at a time.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildSite } from "./site.mjs";
import { richTemplateSite } from "./template-fixture.mjs";

function walk(dir) {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
    });
}

function parseAttributes(raw) {
    const attributes = {};
    const expression = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    for (const match of raw.matchAll(expression)) {
        attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
    }
    return attributes;
}

function sha256(value) {
    return crypto.createHash("sha256").update(value).digest("hex");
}

function normalizeHtmlText(value) {
    return value
        .replace(/\b(\d{4})–\d{4}\b/g, "$1–CURRENT_YEAR")
        .replace(/<lastbuilddate>[^<]*<\/lastbuilddate>/gi, "<lastBuildDate>NOW</lastBuildDate>");
}

function parseHtml(html) {
    const lang = html.match(/<html\b[^>]*\blang="([^"]*)"/i)?.[1] ?? "";
    const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
    const metas = [];
    for (const match of html.matchAll(/<meta\b([^>]*?)\/?>/gi)) {
        const attributes = parseAttributes(match[1]);
        metas.push(
            `${attributes.name ?? attributes.property ?? attributes["http-equiv"] ?? "?"}=${attributes.content ?? ""}`,
        );
    }
    const links = [];
    for (const match of html.matchAll(/<link\b([^>]*?)\/?>/gi)) {
        const a = parseAttributes(match[1]);
        links.push({
            rel: a.rel ?? "",
            href: a.href ?? "",
            ...(a.type ? { type: a.type } : {}),
            ...(a.hreflang ? { hreflang: a.hreflang } : {}),
            ...(a.title ? { title: a.title } : {}),
            ...(a.integrity ? { integrity: a.integrity } : {}),
            ...(a.crossorigin ? { crossorigin: a.crossorigin } : {}),
            ...(a.sizes ? { sizes: a.sizes } : {}),
            ...(a.media ? { media: a.media } : {}),
        });
    }
    const scripts = [];
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        const a = parseAttributes(match[1]);
        const inline = match[2].trim();
        scripts.push({
            ...(a.src ? { src: a.src } : {}),
            ...(a.type ? { type: a.type } : {}),
            ...(a.defer !== undefined ? { defer: true } : {}),
            ...(a.async !== undefined ? { async: true } : {}),
            ...(a.integrity ? { integrity: a.integrity } : {}),
            ...(a.crossorigin ? { crossorigin: a.crossorigin } : {}),
            ...(a.id ? { id: a.id } : {}),
            ...(inline ? { inline: normalizeHtmlText(inline) } : {}),
        });
    }
    const ids = [...html.matchAll(/\bid="([^"]*)"/gi)].map((match) => match[1]);
    const idCounts = new Map();
    for (const id of ids) idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
    const duplicateIds = [...idCounts]
        .filter(([, count]) => count > 1)
        .map(([id, count]) => `${id}:${count}`)
        .sort();

    const bodyInner = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? "";
    const tokens = [];
    let preDepth = 0;
    let svgDepth = 0;
    let svgStart = 0;
    let svgHeader = "";
    const tokenExpression = /<[^>]+>|[^<]+/g;
    for (const match of bodyInner.matchAll(tokenExpression)) {
        const token = match[0];
        if (svgDepth > 0) {
            if (/^<svg\b/i.test(token)) svgDepth++;
            else if (/^<\/svg\s*>/i.test(token)) {
                svgDepth--;
                if (svgDepth === 0) {
                    tokens.push(`${svgHeader}:sha256=${sha256(bodyInner.slice(svgStart, match.index))}`);
                }
            }
            continue;
        }
        if (/^<svg\b/i.test(token)) {
            svgDepth = 1;
            svgStart = match.index + token.length;
            const a = parseAttributes(token.slice(4, -1));
            svgHeader = `svg${a.class ? `.${String(a.class).replaceAll(/\s+/g, ".")}` : ""}`;
            continue;
        }
        if (/^<pre\b/i.test(token)) preDepth++;
        if (/^<\/pre\s*>/i.test(token)) preDepth = Math.max(0, preDepth - 1);
        if (/^<[^>]+>/.test(token)) {
            const closing = token.startsWith("</");
            const selfClosing = token.endsWith("/>");
            const name = token.match(/^<\/?\s*([\w:-]+)/)?.[1].toLowerCase() ?? "?";
            if (closing) {
                tokens.push(`/${name}`);
            } else {
                const rawAttributes = token.slice(name.length + 1, selfClosing ? -2 : -1).trim();
                const attributes = Object.entries(parseAttributes(rawAttributes))
                    .filter(([key]) => !/^on/i.test(key))
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([key, value]) => `${key}="${value}"`)
                    .join(" ");
                tokens.push(`${name}${attributes ? ` ${attributes}` : ""}${selfClosing ? "/" : ""}`);
            }
        } else {
            const text = preDepth > 0 ? token : token.replace(/\s+/g, " ");
            if (text.trim()) tokens.push(`text:${normalizeHtmlText(text)}`);
        }
    }

    return {
        lang,
        title,
        metas,
        links,
        scripts,
        duplicateIds,
        bodyTokens: tokens,
    };
}

function decodeXml(value) {
    return value
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&quot;", '"')
        .replaceAll("&apos;", "'")
        .replaceAll("&amp;", "&");
}

function parseXml(text) {
    const root = { name: "#root", attributes: {}, children: [], text: "" };
    const stack = [root];
    const normalized = text.replace(/<\?xml[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
    const expression = /<!\[CDATA\[([\s\S]*?)\]\]>|<[^>]+>|[^<]+/g;
    for (const match of normalized.matchAll(expression)) {
        const token = match[0];
        if (match[1] !== undefined) {
            stack.at(-1).text += match[1];
        } else if (token.startsWith("</")) {
            stack.pop();
        } else if (token.startsWith("<")) {
            const name = token.match(/^<\s*([\w:.-]+)/)?.[1];
            if (!name) continue;
            const selfClosing = token.endsWith("/>");
            const rawAttributes = token.slice(name.length + 1, selfClosing ? -2 : -1);
            const node = {
                name,
                attributes: parseAttributes(rawAttributes),
                children: [],
                text: "",
            };
            stack.at(-1).children.push(node);
            if (!selfClosing) stack.push(node);
        } else if (token.trim()) {
            stack.at(-1).text += decodeXml(token.trim());
        }
    }

    function clean(node) {
        const dynamic = node.name === "lastBuildDate" || (node.name === "updated" && node.children.length === 0);
        return {
            name: node.name,
            ...(Object.keys(node.attributes).length ? { attributes: node.attributes } : {}),
            ...(dynamic ? { text: "NOW" } : node.text ? { text: node.text } : {}),
            ...(node.children.length ? { children: node.children.map(clean) } : {}),
        };
    }
    return root.children.map(clean);
}

export function captureBuiltSite(site) {
    const files = site
        .files()
        .map((file) => file.replaceAll("\\", "/"))
        .sort();
    const pages = {};
    const json = {};
    const xml = {};
    const assets = {};
    for (const file of files) {
        const full = path.join(site.publicDir, file);
        const bytes = fs.readFileSync(full);
        if (file.endsWith(".html")) {
            pages[file] = parseHtml(bytes.toString("utf8"));
        } else if (file.endsWith(".json")) {
            json[file] = JSON.parse(bytes.toString("utf8"));
        } else if (file.endsWith(".xml")) {
            xml[file] = parseXml(bytes.toString("utf8"));
        } else if (file.endsWith(".css") || file.endsWith(".js")) {
            assets[file] = { bytes: bytes.length, sha256: sha256(bytes) };
        }
    }
    return { files, pages, json, xml, assets };
}

export function buildTemplateBaseline() {
    const site = buildSite(richTemplateSite());
    try {
        return captureBuiltSite(site);
    } finally {
        site.cleanup();
    }
}
