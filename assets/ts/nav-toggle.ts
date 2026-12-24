import { onDomReady } from "./lib/dom";
import { delayTime, throttle } from "./lib/throttle";

export function initNavToggle(): void {
    onDomReady(() => {
        const navToggleLabel = document.querySelector<HTMLElement>(".nav-toggle");
        const navToggle = document.getElementById("nav-toggle");
        const header = document.querySelector<HTMLElement>(".header");
        const navCurtain = document.querySelector<HTMLElement>(".nav-curtain");
        if (
            navToggleLabel === null ||
            !(navToggle instanceof HTMLInputElement) ||
            header === null ||
            navCurtain === null
        ) {
            return;
        }
        const toggle = navToggle;
        const toggleLabel = navToggleLabel;
        const headerElement = header;
        const curtain = navCurtain;

        // Create the animated nav toggle icon.
        const navToggleLabelInner = document.createElement("div");
        navToggleLabelInner.className = "nav-toggle-inner";
        toggleLabel.appendChild(navToggleLabelInner);
        for (let index = 0; index < 3; index += 1) {
            navToggleLabelInner.appendChild(document.createElement("span"));
        }

        toggle.addEventListener("change", () => {
            if (toggle.checked) {
                headerElement.classList.add("open");
                toggleLabel.classList.add("open");
                headerElement.classList.remove("fade");
                curtain.style.display = "block";
            } else {
                headerElement.classList.remove("open");
                toggleLabel.classList.remove("open");
                headerElement.classList.add("fade");
                // Removing display:block immediately breaks the CSS animation.
                // animationend on the curtain performs that cleanup instead.
            }
        });

        curtain.addEventListener("animationend", (event) => {
            if (!toggle.checked && event.target instanceof Element) {
                event.target.removeAttribute("style");
            }
        });

        window.addEventListener(
            "scroll",
            throttle(() => {
                checkInput();
            }, delayTime),
        );

        const maxWidth = window
            .getComputedStyle(document.documentElement, null)
            .getPropertyValue("--max-width");
        const mediaQuery = window.matchMedia(`(max-width: ${maxWidth})`);
        mediaQuery.addListener((event) => {
            if (!event.matches) {
                closeNav(true);
            }
        });

        function checkInput(): void {
            // https://github.com/reuixiy/hugo-theme-meme/issues/171
            const input = document.getElementById("search-input");
            if (input !== null && input === document.activeElement) {
                return;
            }
            closeNav();
        }

        function closeNav(noFade = false): void {
            if (!toggle.checked) {
                return;
            }
            toggle.checked = false;
            headerElement.classList.remove("open");
            toggleLabel.classList.remove("open");
            if (noFade) {
                curtain.removeAttribute("style");
            } else {
                headerElement.classList.add("fade");
            }
        }
    });
}
