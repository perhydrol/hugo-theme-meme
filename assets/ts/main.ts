import * as params from "@params";
import { initAlgoliaSearch } from "./algolia-search";
import { initBackToTop } from "./back-to-top";
import { initComments } from "./comments";
import { initCopy } from "./copy";
import { initDarkModeEarly, initDarkModeInteraction, type DarkModeController } from "./dark-mode";
import { initForceHttps } from "./force-https";
import { initHeader } from "./header";
import { initKatex } from "./katex";
import { delayTime, throttle } from "./lib/throttle";
import { initLunrSearch } from "./lunr-search";
import { initMathJax } from "./mathjax";
import { initMermaid } from "./mermaid";
import { initMultilingual } from "./multilingual";
import { initNavToggle } from "./nav-toggle";
import { initPostWidgets } from "./post-widgets";
import { initThirdPartyDeferred } from "./third-party-deferred";

// These flags are esbuild defines supplied by layouts/partials/script.html.
// Disabled branches are removed at build time, so unused feature modules do
// not add code, listeners or dependency requests to the final bundle.

if (MEME_ENABLE_FORCE_HTTPS) {
  initForceHttps(params.forceHttpsHost);
}

if (MEME_ENABLE_HEADER) {
  initHeader(params.header);
}

if (MEME_ENABLE_NAV_TOGGLE) {
  initNavToggle();
}

if (MEME_ENABLE_BACK_TO_TOP) {
  initBackToTop();
}

let darkMode: DarkModeController | null = null;
if (MEME_ENABLE_DARK_MODE) {
  darkMode = initDarkModeEarly(params.darkMode);
  initDarkModeInteraction(darkMode);
}

if (MEME_ENABLE_MULTILINGUAL) {
  initMultilingual();
}

if (MEME_ENABLE_COPY) {
  initCopy(params.copy);
}

if (MEME_ENABLE_COMMENTS) {
  initComments(params.comments);
}

if (MEME_ENABLE_LUNR_SEARCH) {
  initLunrSearch(params.lunr);
}

if (MEME_ENABLE_ALGOLIA_SEARCH) {
  initAlgoliaSearch(params.algolia);
}

if (MEME_ENABLE_KATEX) {
  initKatex();
}

if (MEME_ENABLE_MATHJAX) {
  initMathJax();
}

if (MEME_ENABLE_MERMAID) {
  initMermaid();
}

if (MEME_ENABLE_MEDIUM_ZOOM || MEME_ENABLE_QRCODE) {
  initPostWidgets();
}

if (MEME_ENABLE_DEFERRED_THIRD_PARTY) {
  initThirdPartyDeferred();
}

// Compatibility surface for custom.js and site template overrides.
window.throttle = throttle;
window.delayTime = delayTime;
window.meme = {
  throttle,
  delayTime,
  ...(darkMode === null
    ? {}
    : {
        getCurrentTheme: darkMode.getCurrentTheme,
        changeMode: darkMode.changeMode,
      }),
};
