import * as params from "@params";
import { isRecord, onDomReady } from "./lib/dom";

const SUPPORTED_SCHEMAS = [
    "http://nodeinfo.diaspora.software/ns/schema/2.0",
    "http://nodeinfo.diaspora.software/ns/schema/2.1",
];

type TextControl = HTMLInputElement | HTMLTextAreaElement;

export interface FedishareOptions {
    nodeinfoTimeoutMs: number;
}

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
        controller.abort();
    }, timeoutMs);
    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
            throw new Error(`Request failed with status ${response.status}: ${url}`);
        }
        return (await response.json()) as unknown;
    } finally {
        window.clearTimeout(timer);
    }
}

async function getSoftwareName(instance: string, timeoutMs: number): Promise<string> {
    for (const option of document.querySelectorAll<HTMLOptionElement>(
        "#fediverse-domains > option",
    )) {
        if (option.value === instance) {
            return option.getAttribute("data-project") ?? "mastodon";
        }
    }

    try {
        const wellKnown = await fetchJson(
            `https://${instance}/.well-known/nodeinfo`,
            timeoutMs,
        );
        if (isRecord(wellKnown) && Array.isArray(wellKnown.links)) {
            for (const link of wellKnown.links) {
                if (
                    isRecord(link) &&
                    typeof link.rel === "string" &&
                    SUPPORTED_SCHEMAS.includes(link.rel) &&
                    typeof link.href === "string"
                ) {
                    const nodeInfo = await fetchJson(link.href, timeoutMs);
                    if (
                        isRecord(nodeInfo) &&
                        isRecord(nodeInfo.software) &&
                        typeof nodeInfo.software.name === "string"
                    ) {
                        return nodeInfo.software.name;
                    }
                    throw new Error("nodeinfo link does not contain a software name");
                }
            }
        }
        throw new Error(".well-known/nodeinfo file does not contain a nodeinfo link");
    } catch (error: unknown) {
        console.error(error);
        // The download probably failed because of CORS; assume Mastodon or compatible.
        return "mastodon";
    }
}

function readProjects(): Map<string, string> | null {
    const raw = document.body.getAttribute("data-projects");
    if (raw === null) {
        return null;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) {
            return null;
        }
        const projects = new Map<string, string>();
        for (const [name, endpoint] of Object.entries(parsed)) {
            if (typeof endpoint === "string") {
                projects.set(name, endpoint);
            }
        }
        return projects.size > 0 ? projects : null;
    } catch (error: unknown) {
        console.error("Could not read the Fediverse sharing endpoints", error);
        return null;
    }
}

function textControl(id: string): TextControl | null {
    const element = document.getElementById(id);
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        return element;
    }
    return null;
}

function readRememberedInstance(): string | null {
    try {
        return window.localStorage.getItem("mastodonInstance");
    } catch (error: unknown) {
        console.error("Could not read the remembered Fediverse instance", error);
        return null;
    }
}

function rememberInstance(instance: string | null): void {
    try {
        if (instance === null) {
            window.localStorage.removeItem("mastodonInstance");
        } else {
            window.localStorage.setItem("mastodonInstance", instance);
        }
    } catch (error: unknown) {
        console.error("Could not save the Fediverse instance", error);
    }
}

export function initFedishare(options: FedishareOptions): void {
    onDomReady(() => {
        const shareForm = document.getElementById("shareForm");
        const instanceInput = document.getElementById("instance");
        const rememberInput = document.getElementById("rememberInstance");
        const submit = document.getElementById("submit");
        const titleInput = textControl("title");
        const descriptionInput = textControl("description");
        const urlInput = textControl("url");
        if (
            !(shareForm instanceof HTMLFormElement) ||
            !(instanceInput instanceof HTMLInputElement) ||
            !(rememberInput instanceof HTMLInputElement) ||
            !(submit instanceof HTMLButtonElement) ||
            titleInput === null ||
            descriptionInput === null ||
            urlInput === null
        ) {
            return;
        }
        const submitButton = submit;
        const instanceField = instanceInput;

        const timeoutMs =
            Number.isFinite(options.nodeinfoTimeoutMs) && options.nodeinfoTimeoutMs > 0
                ? options.nodeinfoTimeoutMs
                : 5000;

        const shareParams = new URLSearchParams(window.location.hash.slice(1));
        titleInput.value = shareParams.get("title") ?? "";
        urlInput.value = shareParams.get("url") ?? "";

        let description = shareParams.get("description") ?? "";
        if (description.length > 250) {
            description = `${description.slice(0, 249)}…`;
        }
        descriptionInput.value = description;

        const remembered = readRememberedInstance();
        if (remembered !== null) {
            instanceField.value = remembered;
            rememberInput.checked = true;
        }

        function updateState(): void {
            submitButton.disabled = instanceField.value.trim() === "";
        }

        shareForm.addEventListener("submit", (event) => {
            event.preventDefault();
            if (submitButton.disabled) {
                return;
            }

            let instance = instanceField.value.trim();

            // Fix URLs mistakenly entered into the instance field.
            instance = instance.replace(/^\w+:[\\/]*/, "");
            instance = instance.replace(/[\\/].*/, "");
            instanceField.value = instance;

            if (instance === "") {
                return;
            }

            rememberInstance(rememberInput.checked ? instance : null);

            const title = titleInput.value.trim();
            const description = descriptionInput.value.trim();
            const url = urlInput.value.trim();
            const text = `${title}\n${description}\n${url}`;

            void getSoftwareName(instance, timeoutMs)
                .then((name) => {
                    const projects = readProjects();
                    if (projects === null) {
                        console.error("The Fediverse sharing endpoints are missing.");
                        return;
                    }
                    const template = projects.get(name) ?? projects.get("mastodon");
                    if (template === undefined) {
                        console.error("No sharing endpoint is configured for this instance.");
                        return;
                    }
                    let endpoint = template;
                    endpoint = endpoint.replace("{title}", encodeURIComponent(title));
                    endpoint = endpoint.replace(
                        "{description}",
                        encodeURIComponent(description),
                    );
                    endpoint = endpoint.replace("{url}", encodeURIComponent(url));
                    endpoint = endpoint.replace("{text}", encodeURIComponent(text));
                    window.location.href = `https://${instance}/${endpoint}`;
                })
                .catch((error: unknown) => {
                    console.error("Could not prepare the share link", error);
                });
        });

        instanceField.addEventListener("input", updateState);
        updateState();
    });
}

initFedishare(params.fedishare);
