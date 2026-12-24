// Build-time feature switches supplied to js.Build through its `defines` map.
declare const MEME_ENABLE_FORCE_HTTPS: boolean;
declare const MEME_ENABLE_HEADER: boolean;
declare const MEME_ENABLE_NAV_TOGGLE: boolean;
declare const MEME_ENABLE_BACK_TO_TOP: boolean;
declare const MEME_ENABLE_DARK_MODE: boolean;
declare const MEME_ENABLE_MULTILINGUAL: boolean;
declare const MEME_ENABLE_COPY: boolean;
declare const MEME_ENABLE_COMMENTS: boolean;
declare const MEME_ENABLE_LUNR_SEARCH: boolean;
declare const MEME_ENABLE_ALGOLIA_SEARCH: boolean;
declare const MEME_ENABLE_KATEX: boolean;
declare const MEME_ENABLE_MATHJAX: boolean;
declare const MEME_ENABLE_MERMAID: boolean;
declare const MEME_ENABLE_MEDIUM_ZOOM: boolean;
declare const MEME_ENABLE_QRCODE: boolean;
declare const MEME_ENABLE_DEFERRED_THIRD_PARTY: boolean;

/** The small clipboard surface shared by the native API and clipboard-polyfill. */
interface MemeClipboard {
  writeText(text: string): Promise<void>;
}

interface MemePublicApi {
  readonly throttle: <This, Args extends unknown[]>(
    fn: (this: This, ...args: Args) => void,
    wait: number,
  ) => (this: This, ...args: Args) => void;
  readonly delayTime: number;
  readonly getCurrentTheme?: () => string;
  readonly changeMode?: () => void;
}

interface Window {
  /** Legacy global used by third-party comment templates and custom scripts. */
  getCurrentTheme?: () => string;
  /** Legacy global kept for custom scripts that followed main.js. */
  changeMode?: () => void;
  throttle: MemePublicApi["throttle"];
  delayTime: number;
  meme: MemePublicApi;
  loadComments?: () => void;
  clipboard?: MemeClipboard;
  /** Mermaid's inline configuration is explicitly published by its template. */
  mermaidConfig?: MermaidConfiguration;
}

interface MermaidConfiguration {
  startOnLoad?: boolean;
  flowchart?: {
    useMaxWidth?: boolean;
    htmlLabels?: boolean;
  };
  theme?: string;
  [key: string]: unknown;
}

interface MermaidApi {
  initialize(config: MermaidConfiguration): void;
  init(): unknown;
  run?(): unknown;
}

interface Window {
  mermaid?: MermaidApi;
}

/** Mermaid templates from older site overrides may still use a top-level const. */
declare var mermaidConfig: MermaidConfiguration | undefined;

interface LunrSearchResult {
  ref: string;
  score: number;
}

interface LunrIndex {
  search(query: string): LunrSearchResult[];
}

type LunrLanguagePlugin = (this: LunrBuilder) => void;

interface LunrBuilder {
  use(plugin: LunrLanguagePlugin): this;
  ref(name: string): this;
  field(name: string): this;
  add(document: object): this;
}

interface LunrStatic {
  (configure: (this: LunrBuilder) => void): LunrIndex;
  hasOwnProperty(name: PropertyKey): boolean;
  [key: string]: unknown;
}

declare const lunr: LunrStatic;

interface InstantSearchHelper {
  setQuery(query: string): this;
  search(): unknown;
}

interface InstantSearchWidget {
  init?(options: { helper: InstantSearchHelper }): void;
  render?(options: { state: { query?: unknown }; results: { hits?: unknown } }): void;
}

interface InstantSearchInstance {
  addWidgets?(widgets: InstantSearchWidget[]): void;
  addWidget(widget: InstantSearchWidget): void;
  start(): unknown;
}

interface InstantSearchOptions {
  searchClient: unknown;
  indexName: string;
}

declare function instantsearch(options: InstantSearchOptions): InstantSearchInstance;
