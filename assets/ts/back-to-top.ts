import { onDomReady } from "./lib/dom";
import { delayTime, throttle } from "./lib/throttle";

export function initBackToTop(): void {
    onDomReady(() => {
        const backToTop = document.getElementById("back-to-top");
        if (backToTop === null) {
            return;
        }

        window.addEventListener(
            "scroll",
            throttle(() => {
                if (window.scrollY > 100) {
                    backToTop.classList.add("show");
                } else {
                    backToTop.classList.remove("show");
                }
            }, delayTime),
        );
    });
}
