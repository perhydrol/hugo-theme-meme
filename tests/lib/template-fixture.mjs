// Deterministic content and configuration shared by the template
// modernization regression tests. Nothing here is written back to the repo.
import { readExampleConfig } from "./site.mjs";

export const richOverride = `[outputs]
home = ["HTML", "SectionsAtom", "SectionsRSS", "SearchIndex", "Algolia"]

[pagination]
pagerSize = 3

[frontmatter]
lastmod = ["lastmod", ":default"]

[params]
mainSections = ["posts"]
enableAlgoliaSearch = true
algoliaAppId = "template-app"
algoliaApiKey = "template-key"
algoliaIndexName = "template-index"
enableTOC = true
displayListTitle = true
enableHideInHomepage = true
groupByMonth = true
chineseZodiac = true
i18nMonth = true
`;

export function withUtc(config) {
    return `timeZone = "UTC"\n${config}`;
}

const post = ({ title, date, lastmod, body, ...frontMatter }) => {
    const lines = ["---", `title: ${JSON.stringify(title)}`, `date: ${date}`];
    if (lastmod) lines.push(`lastmod: ${lastmod}`);
    for (const [key, value] of Object.entries(frontMatter)) {
        lines.push(`${key}: ${JSON.stringify(value)}`);
    }
    lines.push("---", "", body ?? "", "");
    return lines.join("\n");
};

const richContent = {
    "posts/alpha.md": post({
        title: 'Alpha "quoted" & <tag>',
        date: "2025-03-15T10:00:00Z",
        lastmod: "2025-03-16T11:30:00Z",
        subtitle: "Subtitle with *emphasis* & `code`",
        description: "Description with **Markdown** & <angle>",
        categories: ["Parent", "Child"],
        tags: ["shared", "common"],
        aliases: ["/legacy/alpha/"],
        body: [
            "## First heading",
            "",
            "Paragraph with **bold**, *italic*, [absolute-safe link](/about/) and <span>raw</span>.",
            "",
            "```js",
            "function demo() {",
            "    return '<tag>&';",
            "}",
            "```",
            "",
            "Footnote reference[^1] and inline quote \"x\" & y.",
            "",
            "[^1]: Footnote body.",
        ].join("\n"),
    }),
    "posts/beta.md": post({
        title: "Beta 2024",
        date: "2024-12-31T23:30:00Z",
        categories: ["Parent"],
        tags: ["shared"],
        body: "Beta body with a [relative link](../alpha/) and a table.\n\n| A | B |\n| - | - |\n| 1 | 2 |",
    }),
    "posts/gamma.md": post({
        title: "Gamma 2025",
        date: "2025-01-01T00:00:00Z",
        categories: ["Other"],
        tags: ["common"],
        body: "Gamma body in January.",
    }),
    "posts/guides/_index.md": "---\ntitle: Guides\n---\n",
    "posts/guides/deep/_index.md": "---\ntitle: Deep Guides\n---\n",
    "posts/guides/deep/guide.md": post({
        title: "Deep Guide",
        date: "2025-06-01T08:00:00Z",
        categories: ["Parent", "Child"],
        tags: ["shared", "common"],
        body: "Guide body in a nested section.",
    }),
    "posts/chinese.md": post({
        title: "Chinese New Year",
        date: "2023-02-02T12:00:00Z",
        categories: ["Other"],
        tags: ["common"],
        body: "Old post for cross-year archives.",
    }),
    "posts/hidden.md": post({
        title: "Hidden On Homepage",
        date: "2022-05-05T05:05:05Z",
        categories: ["Parent"],
        tags: ["shared"],
        hideInHomepage: true,
        body: "Not shown on the home page list.",
    }),
    "about/index.md":
        "---\ntitle: About\ndate: 2021-01-01T00:00:00Z\n---\n\nAbout page outside mainSections.\n",
    "empty/_index.md": "---\ntitle: Empty Section\n---\n",
    "archives/_index.md": "---\ntitle: Archives\n---\n",
};

export function richTemplateSite() {
    return {
        config: withUtc(readExampleConfig("en")),
        overrides: [richOverride],
        content: richContent,
        baseURL: "http://127.0.0.1:1314/",
    };
}

export function multilingualTemplateSite() {
    return {
        config: withUtc(readExampleConfig("en")),
        overrides: [
            `defaultContentLanguage = "en"
defaultContentLanguageInSubdir = true

[languages.en]
label = "English"
locale = "en-US"
weight = 1

[languages.de]
label = "Deutsch"
locale = "de-DE"
weight = 2

[languages.ja]
label = "日本語"
locale = "ja-JP"
weight = 3

[pagination]
pagerSize = 3

[params]
mainSections = ["posts"]
enableLangToggle = true
groupByMonth = true
chineseZodiac = true
`,
        ],
        content: {
            "posts/shared.en.md": post({
                title: "English Shared",
                date: "2025-04-01T00:00:00Z",
                categories: ["News"],
                tags: ["tag-one"],
                body: "English body.",
            }),
            "posts/shared.de.md": post({
                title: "Deutsch Geteilt",
                date: "2025-04-01T00:00:00Z",
                categories: ["Neuigkeiten"],
                tags: ["tag-eins"],
                body: "Deutscher Inhalt.",
            }),
            "posts/shared.ja.md": post({
                title: "日本語共有",
                date: "2025-04-01T00:00:00Z",
                categories: ["ニュース"],
                tags: ["タグ"],
                body: "日本語の本文。",
            }),
            "posts/only-en.md": post({
                title: "Only English",
                date: "2024-02-02T00:00:00Z",
                categories: ["News"],
                tags: ["tag-one"],
                body: "Missing German and Japanese translations.",
            }),
        },
        baseURL: "http://127.0.0.1:1314/docs/",
    };
}
