import { isPromiseLike, isRecord, onDomReady } from "./lib/dom";
import {
  appendSearchResult,
  closeSearchNavigation,
  detachChildren,
  searchHeading,
  searchTarget,
  truncateToEndOfSentence,
  type SearchStrings,
} from "./lib/search";

export interface AlgoliaSearchOptions {
  appId: string;
  apiKey: string;
  indexName: string;
  enableNavToggle: boolean;
  strings: SearchStrings;
}

function reportAsyncFailure(value: unknown): void {
  if (isPromiseLike(value)) {
    void Promise.resolve(value).catch((error: unknown) => {
      console.error("Search request failed", error);
    });
  }
}

interface AlgoliaSearchGlobal {
  algoliasearch?: (appId: string, apiKey: string) => unknown;
  searchClient?: (appId: string, apiKey: string) => unknown;
}

export function initAlgoliaSearch(options: AlgoliaSearchOptions): void {
  onDomReady(() => {
    if (typeof instantsearch !== "function") {
      console.error("InstantSearch is not available; search was not initialized.");
      return;
    }

    const algolia = (window as unknown as { algoliasearch?: AlgoliaSearchGlobal }).algoliasearch;
    const createClient = algolia?.algoliasearch ?? algolia?.searchClient;
    if (typeof createClient !== "function") {
      console.error("Algolia search client is not available; search was not initialized.");
      return;
    }

    let searchClient: unknown;
    try {
      searchClient = createClient(options.appId, options.apiKey);
    } catch (error: unknown) {
      console.error("Algolia search client could not be initialized", error);
      return;
    }

    let search: InstantSearchInstance;
    try {
      search = instantsearch({
        searchClient,
        indexName: options.indexName,
      });
    } catch (error: unknown) {
      console.error("InstantSearch could not be initialized", error);
      return;
    }

    const widgets: InstantSearchWidget[] = [
      {
        init(widgetOptions) {
          const helper = widgetOptions.helper;
          const input = document.getElementById("search-input");
          if (!(input instanceof HTMLInputElement)) {
            return;
          }
          input.addEventListener("input", () => {
            try {
              reportAsyncFailure(helper.setQuery(input.value).search());
            } catch (error: unknown) {
              console.error("Search request failed", error);
            }
          });
        },
      },
      {
        render(widgetOptions) {
          const term =
            typeof widgetOptions.state.query === "string" ? widgetOptions.state.query : "";
          if (term === "") {
            return;
          }

          const hits = widgetOptions.results.hits;
          const results = Array.isArray(hits) ? hits : [];
          const target = searchTarget();
          if (target === null) {
            console.error("Search could not find a result container");
            return;
          }
          detachChildren(target);

          const title = searchHeading(options.strings, results.length, term);
          target.appendChild(title);
          document.title = title.textContent ?? "";

          const template = document.getElementById("search-result");
          if (template instanceof HTMLTemplateElement) {
            for (const hit of results) {
              if (!isRecord(hit)) {
                continue;
              }
              const href = typeof hit.url === "string" ? hit.url : "";
              if (href === "") {
                continue;
              }
              const resultTitle = typeof hit.title === "string" ? hit.title : "";
              const summary = typeof hit.summary === "string" ? hit.summary : "";
              appendSearchResult(target, template, {
                href,
                title: resultTitle,
                summary: truncateToEndOfSentence(summary, 70),
              });
            }
          }
          title.scrollIntoView(true);

          if (options.enableNavToggle) {
            closeSearchNavigation();
          }
        },
      },
    ];

    if (typeof search.addWidgets === "function") {
      search.addWidgets(widgets);
    } else {
      for (const widget of widgets) {
        search.addWidget(widget);
      }
    }

    try {
      reportAsyncFailure(search.start());
    } catch (error: unknown) {
      console.error("Search could not start", error);
    }
  });
}
