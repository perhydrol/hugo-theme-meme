import test from "node:test";
import assert from "node:assert/strict";
import { buildSite, readExampleConfig, readLegacyConfig } from "./lib/site.mjs";

test("qrcode-generator 2.0.4 uses dist/qrcode.js and the browser global", () => {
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
        const text = html.replace(/\\\//g, "/");
        assert.ok(
            html.includes("https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js"),
        );
        assert.ok(!html.includes("qrcode-generator@1.4.4"));
        assert.ok(text.includes("qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];"));
        assert.ok(text.includes('qr.addData("http://127.0.0.1:1314/posts/lab-post/");'));
        assert.ok(text.includes("const qr = qrcode(typeNumber, errorCorrectionLevel);"));
        assert.ok(text.includes("qr.createImgTag()"));
    } finally {
        site.cleanup();
    }
});

test("legacy qrcode path override still loads 1.4.4 and stays compatible", () => {
    const site = buildSite({ config: readLegacyConfig() });
    try {
        const html = site.read("posts/lab-post/index.html");
        assert.ok(html.includes("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"));
        assert.ok(html.includes("qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];"));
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
