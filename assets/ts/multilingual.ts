import { onDomReady } from "./lib/dom";

export function initMultilingual(): void {
    onDomReady(() => {
        const langSwitcher = document.getElementById("lang-switcher");
        const langs = document.getElementById("langs");
        if (langSwitcher === null || langs === null) {
            return;
        }

        langSwitcher.addEventListener("mouseover", () => {
            langs.style.display = "block";
        });
        langSwitcher.addEventListener("mouseout", () => {
            langs.style.display = "none";
        });
    });
}
