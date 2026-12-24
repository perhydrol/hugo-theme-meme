import { isRecord, onDomReady } from "./lib/dom";
import {
    appendSearchResult,
    closeSearchNavigation,
    detachChildren,
    searchHeading,
    searchTarget,
    truncateToEndOfSentence,
    type SearchStrings,
} from "./lib/search";

export interface LunrSearchOptions {
    language: string;
    indexUrl: string;
    enableNavToggle: boolean;
    strings: SearchStrings;
}

type SearchDocument = Record<string, unknown> & { uri: string };

interface SearchState {
    type: "search";
    term: string;
}

function isSearchState(value: unknown): value is SearchState {
    return isRecord(value) && value.type === "search" && typeof value.term === "string";
}

function getLunrRuntime(): LunrStatic | null {
    return typeof lunr === "undefined" ? null : lunr;
}

function readDocuments(value: unknown): SearchDocument[] | null {
    if (!Array.isArray(value)) {
        return null;
    }
    const documents: SearchDocument[] = [];
    for (const item of value) {
        if (isRecord(item) && typeof item.uri === "string") {
            documents.push({ ...item, uri: item.uri });
        }
    }
    return documents;
}

function normalizeText(value: unknown): unknown {
    if (typeof value === "string") {
        return value.normalize("NFC");
    }
    if (Array.isArray(value)) {
        return value.map(normalizeText);
    }
    return value;
}

function normalizeDocument(document: SearchDocument): SearchDocument {
    const normalized: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(document)) {
        // The URI identifies the page; only its searchable text is normalized.
        normalized[field] = field === "uri" ? value : normalizeText(value);
    }
    return normalized as SearchDocument;
}

export function initLunrSearch(options: LunrSearchOptions): void {
    onDomReady(() => {
        let index: LunrIndex | null = null;
        let lookup = new Map<string, SearchDocument>();
        let queuedTerm: string | null = null;
        let queuedDoNotAddState = false;
        let origContent: Node[] | null = null;

        const form = document.getElementById("search");
        const input = document.getElementById("search-input");
        if (!(form instanceof HTMLFormElement) || !(input instanceof HTMLInputElement)) {
            return;
        }
        const searchForm = form;
        const searchInput = input;

        searchForm.addEventListener(
            "submit",
            (event) => {
                event.preventDefault();
                const term = searchInput.value.trim();
                if (term === "") {
                    return;
                }
                startSearch(term, false);
            },
            false,
        );

        if (isSearchState(window.history.state)) {
            startSearch(window.history.state.term, true);
        }

        window.addEventListener(
            "popstate",
            (event: PopStateEvent) => {
                if (isSearchState(event.state)) {
                    startSearch(event.state.term, true);
                } else if (event.state === null && origContent !== null) {
                    const target = searchTarget();
                    if (target !== null) {
                        detachChildren(target);
                        for (const node of origContent) {
                            target.appendChild(node);
                        }
                    }
                    origContent = null;
                }
            },
            false,
        );

        function startSearch(term: string, doNotAddState: boolean): void {
            const normalizedTerm = normalizeText(term);
            if (typeof normalizedTerm !== "string") {
                return;
            }
            searchInput.value = normalizedTerm;
            searchForm.setAttribute("data-running", "true");
            if (index !== null) {
                search(normalizedTerm, doNotAddState);
            } else if (queuedTerm !== null) {
                queuedTerm = normalizedTerm;
                queuedDoNotAddState = doNotAddState;
            } else {
                queuedTerm = normalizedTerm;
                queuedDoNotAddState = doNotAddState;
                initIndex();
            }
        }

        function searchDone(): void {
            searchForm.removeAttribute("data-running");

            // A magic trick to make the search field lose focus on mobile,
            // preventing the virtual keyboard from reopening.
            const header = document.querySelector<HTMLElement>(".header");
            if (header !== null && header.classList.contains("fade")) {
                searchInput.blur();
            }

            queuedTerm = null;
            queuedDoNotAddState = false;
        }

        function initIndex(): void {
            const runtime = getLunrRuntime();
            if (runtime === null) {
                console.error("Lunr is not available; the search index was not requested.");
                searchDone();
                return;
            }

            const request = new XMLHttpRequest();
            request.open("GET", options.indexUrl);
            request.responseType = "json";
            request.addEventListener(
                "load",
                () => {
                    const response: unknown = request.response;
                    const documents = readDocuments(response);
                    if (documents === null) {
                        console.error(
                            "Search index could not be downloaded, was it generated?",
                        );
                        searchDone();
                        return;
                    }

                    const nextLookup = new Map<string, SearchDocument>();
                    index = runtime(function (this: LunrBuilder) {
                        if (
                            options.language !== "en" &&
                            Object.prototype.hasOwnProperty.call(
                                runtime,
                                options.language,
                            )
                        ) {
                            const plugin = runtime[options.language];
                            if (typeof plugin === "function") {
                                this.use(plugin as LunrLanguagePlugin);
                            }
                        }

                        this.ref("uri");
                        this.field("title");
                        this.field("subtitle");
                        this.field("content");
                        this.field("description");
                        this.field("categories");
                        this.field("tags");

                        for (const document of documents) {
                            const normalizedDocument = normalizeDocument(document);
                            this.add(normalizedDocument);
                            nextLookup.set(normalizedDocument.uri, normalizedDocument);
                        }
                    });
                    lookup = nextLookup;

                    if (queuedTerm !== null) {
                        search(queuedTerm, queuedDoNotAddState);
                    }
                },
                false,
            );
            request.addEventListener("error", searchDone, false);
            request.send(null);
        }

        function search(term: string, doNotAddState: boolean): void {
            try {
                if (index === null) {
                    return;
                }
                let results: LunrSearchResult[];
                try {
                    results = index.search(term);
                } catch (error: unknown) {
                    console.error("Search query failed", error);
                    return;
                }
                if (!Array.isArray(results)) {
                    console.error("Search query returned an invalid result set");
                    return;
                }

                const target = searchTarget();
                if (target === null) {
                    console.error("Search could not find a result container");
                    return;
                }
                const replaced = detachChildren(target);
                if (origContent === null) {
                    origContent = replaced;
                }

                const title = searchHeading(options.strings, results.length, term);
                target.appendChild(title);
                document.title = title.textContent ?? "";

                const template = document.getElementById("search-result");
                if (template instanceof HTMLTemplateElement) {
                    for (const result of results) {
                        const doc = lookup.get(result.ref);
                        if (doc === undefined) {
                            continue;
                        }
                        const titleText = typeof doc.title === "string" ? doc.title : "";
                        const content = typeof doc.content === "string" ? doc.content : "";
                        appendSearchResult(target, template, {
                            href: doc.uri,
                            title: titleText,
                            summary: truncateToEndOfSentence(content, 70),
                        });
                    }
                }
                title.scrollIntoView(true);

                if (!doNotAddState) {
                    window.history.pushState(
                        { type: "search", term } satisfies SearchState,
                        title.textContent ?? "",
                        `#search=${encodeURIComponent(term)}`,
                    );
                }

                if (options.enableNavToggle) {
                    closeSearchNavigation();
                }
            } finally {
                searchDone();
            }
        }
    });
}
