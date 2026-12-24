import { onDomReady } from "./lib/dom";

export interface CopyOptions {
    copyText: string;
    copiedText: string;
    errorText: string;
    autoHide: boolean;
    clipboardSource: string;
}

export function initCopy(options: CopyOptions): void {
    onDomReady(() => {
        document.querySelectorAll<HTMLPreElement>(".post-body > pre").forEach((pre) => {
            const parent = pre.parentElement;
            if (parent === null) {
                return;
            }
            const container = document.createElement("div");
            parent.replaceChild(container, pre);
            container.appendChild(pre);
        });

        const nativeClipboard = navigator.clipboard;
        if (nativeClipboard) {
            addCopyButtons(nativeClipboard, options);
            return;
        }

        const script = document.createElement("script");
        script.src = options.clipboardSource;
        script.defer = true;
        script.onload = () => {
            const fallbackClipboard = window.clipboard;
            if (fallbackClipboard !== undefined) {
                addCopyButtons(fallbackClipboard, options);
            } else {
                console.error("clipboard-polyfill loaded without a clipboard object");
            }
        };
        script.onerror = () => {
            console.error("Could not load the clipboard fallback script");
        };
        document.head.appendChild(script);
    });
}

function addCopyButtons(clipboard: MemeClipboard, options: CopyOptions): void {
    const containers = document.querySelectorAll<HTMLElement>(
        "table.lntable, .highlight > pre, .post-body > div > pre",
    );

    containers.forEach((container) => {
        const parent = container.parentElement;
        if (parent === null) {
            return;
        }
        parent.style.position = "relative";

        let codeBlock: HTMLElement | undefined;
        if (container.classList.contains("lntable")) {
            codeBlock = container.querySelectorAll<HTMLElement>(".lntd")[1];
        } else {
            codeBlock = container.querySelector<HTMLElement>("code") ?? undefined;
        }
        if (codeBlock === undefined) {
            return;
        }

        const button = document.createElement("button");
        button.className = "copy-button";
        button.type = "button";
        button.innerText = options.copyText;

        button.addEventListener("click", () => {
            Promise.resolve()
                .then(() => clipboard.writeText(codeBlock.innerText))
                .then(() => {
                    // Chrome does not always blur the button automatically.
                    button.blur();
                    button.innerText = options.copiedText;
                    window.setTimeout(() => {
                        button.innerText = options.copyText;
                    }, 1000);
                })
                .catch((error: unknown) => {
                    button.innerText = options.errorText;
                    console.error(error);
                });
        });

        container.appendChild(button);

        if (options.autoHide) {
            parent.addEventListener("mouseover", () => {
                button.style.visibility = "visible";
                button.style.opacity = "1";
            });
            parent.addEventListener("mouseout", () => {
                button.style.visibility = "hidden";
                button.style.opacity = "0";
            });
        }
    });
}
