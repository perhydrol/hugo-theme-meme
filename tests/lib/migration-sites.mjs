// Four stable sample sites used before and after the TypeScript migration.
import { readExampleConfig } from "./site.mjs";

export const allOffOverride = `[params]
mainSections = ["posts"]
enableHeader = false
enableBackToTop = false
enableBackToTopAutoHide = false
enableDarkMode = false
enableNavToggle = false
enableLangToggle = false
enableCopy = false
enableComments = false
enableLunrSearch = false
enableAlgoliaSearch = false
enableForceHTTPS = false
enablePostShare = false
enableMathJax = false
enableKaTeX = false
enableMermaid = false
enableMediumZoom = false
enableInstantPage = false
enableServiceWorker = false
displayBusuanziPagePV = false
displayBusuanziSiteUVAndPV = false
fetchFediverseInstances = false
`;

export const productionOverride = `[params]
mainSections = ["posts"]
enableFingerprint = true
enableSRI = true
enableServiceWorker = true
enableForceHTTPS = false
enableComments = true
autoLoadComments = false
enableGiscus = true
`;

export const multilingualOverride = `defaultContentLanguage = "en"
defaultContentLanguageInSubdir = true

[languages.en]
label = "English"
locale = "en-US"
weight = 1

[languages.de]
label = "Deutsch"
locale = "de-DE"
weight = 2

[params]
mainSections = ["posts"]
enableLangToggle = true
`;

export function migrationCases() {
    return [
        {
            name: "default",
            config: readExampleConfig("en"),
            overrides: [],
            baseURL: "http://127.0.0.1:1314/",
        },
        {
            name: "all-off",
            config: readExampleConfig("en"),
            overrides: [allOffOverride],
            baseURL: "http://127.0.0.1:1314/",
        },
        {
            name: "production-full",
            config: readExampleConfig("en"),
            overrides: [productionOverride],
            baseURL: "http://127.0.0.1:1314/",
        },
        {
            name: "multilingual-subpath",
            config: readExampleConfig("en"),
            overrides: [multilingualOverride],
            baseURL: "http://127.0.0.1:1314/docs/",
        },
    ];
}
