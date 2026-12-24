import test from "node:test";
import assert from "node:assert/strict";
import { buildSite, readExampleConfig, readLegacyConfig } from "./lib/site.mjs";

function qrData(html) {
    const match = html.match(/<script type="application\/json" id="qrcode-config">([\s\S]*?)<\/script>/);
    assert.ok(match, "qrcode config is present");
    return JSON.parse(match[1]).data;
}

test("qrcode-generator 2.0.4 uses dist/qrcode.js and a JSON page configuration", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: [`
[params]
mainSections = ["posts"]
enablePostShare = true
postShareItems = ["qrcode"]
enableMediumZoom = false
enableInstantPage = false
enableLunrSearch = false
enableComments = false
enableCopy = false
`],
    });
    try {
        const html = site.read("posts/lab-post/index.html");
        assert.ok(
            html.includes("https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js"),
        );
        assert.ok(!html.includes("qrcode-generator@1.4.4"));
        assert.equal(qrData(html.replace(/\\\//g, "/")), "http://127.0.0.1:1314/posts/lab-post/");
    } finally {
        site.cleanup();
    }
});

test("legacy qrcode path override still loads 1.4.4 and stays compatible", () => {
    const site = buildSite({ config: readLegacyConfig() });
    try {
        const html = site.read("posts/lab-post/index.html");
        assert.ok(html.includes("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"));
        assert.equal(qrData(html.replace(/\\\//g, "/")), "http://127.0.0.1:1314/posts/lab-post/");
    } finally {
        site.cleanup();
    }
});

test("disabled post sharing does not request the qrcode script", () => {
    const site = buildSite({
        config: readExampleConfig("en"),
        overrides: ["[params]\nenablePostShare = false\n"],
    });
    try {
        const html = site.read("posts/lab-post/index.html");
        assert.ok(!site.text().includes("qrcode-generator@"));
        assert.ok(!html.includes("qrcode-img"));
    } finally {
        site.cleanup();
    }
});
