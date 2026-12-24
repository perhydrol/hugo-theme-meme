import { onDomReady } from "./lib/dom";
import { delayTime, throttle } from "./lib/throttle";

export interface HeaderOptions {
    autoHide: boolean;
}

export function initHeader(options: HeaderOptions): void {
    onDomReady(() => {
        const header = document.querySelector<HTMLElement>(".header");
        if (header === null) {
            return;
        }

        const headerHeight = window.getComputedStyle(header, null).getPropertyValue("height");
        document.documentElement.style.setProperty("--header-height", headerHeight);

        if (!options.autoHide) {
            return;
        }

        let lastScrollY = 0;
        window.addEventListener(
            "scroll",
            throttle(() => {
                if (window.scrollY > lastScrollY) {
                    header.classList.add("hide");
                } else {
                    header.classList.remove("hide");
                }
                lastScrollY = window.scrollY;
            }, delayTime),
        );
    });
}
