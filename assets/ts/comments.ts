import { onDomReady } from "./lib/dom";

export interface CommentsOptions {
    autoLoad: boolean;
}

export function initComments(options: CommentsOptions): void {
    onDomReady(() => {
        if (options.autoLoad) {
            invokeLoadComments();
            return;
        }

        const commentsToggle = document.getElementById("load-comments");
        if (commentsToggle === null) {
            return;
        }

        let loaded = false;
        commentsToggle.addEventListener("click", () => {
            if (loaded || !invokeLoadComments()) {
                return;
            }
            loaded = true;
            commentsToggle.style.display = "none";
        });
    });
}

function invokeLoadComments(): boolean {
    const loadComments = window.loadComments;
    if (typeof loadComments !== "function") {
        return false;
    }
    try {
        loadComments();
        return true;
    } catch (error: unknown) {
        console.error("Could not initialize comments", error);
        return false;
    }
}
