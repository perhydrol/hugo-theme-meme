import { isRecord, onDomReady } from "./lib/dom";
import {
  createStatusUi,
  loadExternalScript,
  type StatusStrings,
  type StatusUi,
} from "./lib/third-party";

export interface CommentsOptions {
  autoLoad: boolean;
  strings: StatusStrings;
}

interface ProviderEntry {
  name: string;
  load: () => Promise<void>;
  loaded: boolean;
}

type ProviderLoader = (config: Record<string, unknown>) => Promise<void>;

interface DisqusConfigFn {
  (this: { page?: Record<string, string> }): void;
}

interface MemeValineConstructor {
  new (options: Record<string, unknown>): unknown;
}

function stringValue(record: Record<string, unknown>, key: string, fallback = ""): string {
  const value = record[key];
  return typeof value === "string" ? value : fallback;
}

function boolValue(record: Record<string, unknown>, key: string, fallback = false): boolean {
  const value = record[key];
  return typeof value === "boolean" ? value : fallback;
}

function numberValue(record: Record<string, unknown>, key: string, fallback: number): number {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function resolveTheme(config: Record<string, unknown>): string {
  const initial = stringValue(config, "initialTheme", "light");
  if (!boolValue(config, "useCurrentTheme")) {
    return initial;
  }
  const current =
    typeof window.getCurrentTheme === "function" ? window.getCurrentTheme() : initial;
  if (current === "dark") {
    return stringValue(config, "themeDark", "dark");
  }
  return stringValue(config, "themeLight", "light");
}

function documentParent(id: string): HTMLElement | null {
  const element = document.getElementById(id);
  return element;
}

const loadGiscus: ProviderLoader = async (config) => {
  const container = documentParent("giscus");
  if (container === null) {
    return;
  }
  const dataset = isRecord(config.dataset) ? config.dataset : {};
  const attributes: Record<string, string> = {};
  for (const [key, value] of Object.entries(dataset)) {
    if (typeof value === "string" && value !== "") {
      attributes[`data-${key}`] = value;
    }
  }
  attributes["data-theme"] = resolveTheme(config);
  await loadExternalScript({
    src: stringValue(config, "src"),
    crossOrigin: "anonymous",
    attributes,
    parent: container,
  });
};

const loadUtterances: ProviderLoader = async (config) => {
  const container = documentParent("utterances");
  if (container === null) {
    return;
  }
  const attributes: Record<string, string> = {
    repo: stringValue(config, "repo"),
    "issue-term": stringValue(config, "issueTerm", "pathname"),
    theme: resolveTheme(config),
  };
  const label = stringValue(config, "label");
  if (label !== "") {
    attributes.label = label;
  }
  await loadExternalScript({
    src: stringValue(config, "src"),
    crossOrigin: "anonymous",
    attributes,
    parent: container,
  });
};

const loadDisqus: ProviderLoader = async (config) => {
  const pageUrl = stringValue(config, "pageUrl");
  const pageIdentifier = stringValue(config, "pageIdentifier");
  const pageTitle = stringValue(config, "pageTitle");
  const configFn: DisqusConfigFn = function (this: { page?: Record<string, string> }) {
    const page = this.page ?? {};
    page.url = pageUrl;
    page.identifier = pageIdentifier;
    page.title = pageTitle;
    this.page = page;
  };
  (window as unknown as { disqus_config?: DisqusConfigFn }).disqus_config = configFn;
  await loadExternalScript({
    src: stringValue(config, "src"),
    parent: document.head,
  });
};

const loadValine: ProviderLoader = async (config) => {
  const container = documentParent("vcomments");
  if (container === null) {
    return;
  }
  const src = stringValue(config, "src");
  const existing = (window as unknown as { Valine?: MemeValineConstructor }).Valine;
  if (existing === undefined) {
    await loadExternalScript({
      src,
      integrity: stringValue(config, "integrity"),
      crossOrigin: "anonymous",
      parent: document.body,
    });
  }
  const ValineConstructor = (window as unknown as { Valine?: MemeValineConstructor }).Valine;
  if (typeof ValineConstructor !== "function") {
    throw new Error("Valine did not publish a constructor");
  }
  const pathValue = stringValue(config, "path");
  const resolvedPath =
    pathValue === "" || pathValue === "location.pathname"
      ? window.location.pathname
      : pathValue;
  const valine = new ValineConstructor({
    el: stringValue(config, "el", "#vcomments"),
    appId: stringValue(config, "appId"),
    appKey: stringValue(config, "appKey"),
    placeholder: stringValue(config, "placeholder"),
    path: resolvedPath,
    avatar: stringValue(config, "avatar", "mm"),
    meta: Array.isArray(config.meta) ? config.meta : ["nick", "mail", "link"],
    pageSize: numberValue(config, "pageSize", 10),
    lang: stringValue(config, "lang", "en"),
    visitor: boolValue(config, "visitor"),
    highlight: boolValue(config, "highlight", true),
    avatarForce: boolValue(config, "avatarForce"),
    recordIP: boolValue(config, "recordIP"),
    serverURLs: stringValue(config, "serverURLs"),
    emojiCDN: stringValue(config, "emojiCDN"),
    emojiMaps: isRecord(config.emojiMaps) ? config.emojiMaps : {},
    enableQQ: boolValue(config, "enableQQ"),
    requiredFields: Array.isArray(config.requiredFields) ? config.requiredFields : [],
  });
  container.dataset.loaded = valine === undefined ? "false" : "true";
};

const loadRemark42: ProviderLoader = async (config) => {
  const host = stringValue(config, "host").replace(/\/+$/, "");
  if (host === "") {
    throw new Error("Remark42 host is empty");
  }
  const components = Array.isArray(config.components)
    ? config.components.filter((component): component is string => typeof component === "string")
    : ["embed"];
  const remarkConfig = {
    host,
    site_id: stringValue(config, "site_id", "remark"),
    components,
    max_shown_comments: numberValue(config, "max_shown_comments", 15),
    theme: stringValue(config, "theme", "light"),
    page_title: stringValue(config, "page_title"),
    locale: stringValue(config, "locale", "en"),
    show_email_subscription: boolValue(config, "show_email_subscription", true),
    simple_view: boolValue(config, "simple_view"),
    no_footer: boolValue(config, "no_footer"),
  };
  (window as unknown as { remark_config?: typeof remarkConfig }).remark_config = remarkConfig;

  const supportsModules = "noModule" in document.createElement("script");
  const extension = supportsModules ? "mjs" : "js";
  await Promise.all(
    remarksComponents(components).map((component) =>
      loadExternalScript({
        src: `${host}/web/${component}.${extension}`,
        parent: document.head,
        async: !supportsModules,
        defer: !supportsModules,
        attributes: supportsModules ? { type: "module" } : {},
      }),
    ),
  );
};

function remarksComponents(components: string[]): string[] {
  return components.length > 0 ? components : ["embed"];
}

const LOADERS: Record<string, ProviderLoader> = {
  giscus: loadGiscus,
  utterances: loadUtterances,
  disqus: loadDisqus,
  valine: loadValine,
  remark42: loadRemark42,
};

function collectProviders(): ProviderEntry[] {
  const entries: ProviderEntry[] = [];
  const elements = document.querySelectorAll<HTMLScriptElement>(
    'script[type="application/json"][data-meme-comments]',
  );
  for (const element of elements) {
    const raw = element.textContent ?? "";
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error: unknown) {
      console.error("Could not parse comment provider configuration", error);
      continue;
    }
    if (!isRecord(parsed)) {
      continue;
    }
    const provider = stringValue(parsed, "provider");
    const loader = LOADERS[provider];
    if (loader === undefined) {
      console.error(`Unknown comment provider: ${provider}`);
      continue;
    }
    entries.push({
      name: provider,
      loaded: false,
      load: () => loader(parsed),
    });
  }
  return entries;
}

export function initComments(options: CommentsOptions): void {
  onDomReady(() => {
    const legacyLoader = window.loadComments;
    const providers = legacyLoader === undefined ? collectProviders() : [];
    const strings: StatusStrings = options.strings;
    const toggle = document.getElementById("load-comments");
    let statusUi: StatusUi | null = null;
    let loading = false;
    let loaded = false;

    const statusElement = createStatusElement(toggle);

    async function loadProviders(): Promise<boolean> {
      if (loading || loaded) {
        return false;
      }
      const pending = providers.filter((provider) => !provider.loaded);
      if (pending.length === 0) {
        loaded = true;
        statusUi?.clear();
        hideToggle(toggle);
        return true;
      }
      loading = true;
      statusUi?.setLoading();
      const results = await Promise.allSettled(
        pending.map(async (provider) => {
          await provider.load();
          provider.loaded = true;
        }),
      );
      loading = false;
      let failed = false;
      for (const result of results) {
        if (result.status === "rejected") {
          failed = true;
          console.error("Could not initialize comments", result.reason);
        }
      }
      if (failed) {
        statusUi?.showError();
        return false;
      }
      loaded = true;
      statusUi?.clear();
      hideToggle(toggle);
      return true;
    }

    if (providers.length > 0) {
      statusUi = createStatusUi(statusElement, strings, () => {
        void loadProviders();
      });
      window.loadComments = (): void => {
        void loadProviders();
      };
      if (options.autoLoad) {
        void loadProviders();
        return;
      }
      if (toggle === null) {
        return;
      }
      toggle.addEventListener("click", () => {
        void loadProviders();
      });
      return;
    }

    if (legacyLoader === undefined) {
      return;
    }

    if (options.autoLoad) {
      invokeLegacyLoader(legacyLoader);
      return;
    }

    if (toggle === null) {
      return;
    }
    let legacyLoaded = false;
    toggle.addEventListener("click", () => {
      if (legacyLoaded || !invokeLegacyLoader(legacyLoader)) {
        return;
      }
      legacyLoaded = true;
      hideToggle(toggle);
    });
  });
}

function createStatusElement(toggle: HTMLElement | null): HTMLElement {
  const existing = document.getElementById("comments-status");
  if (existing !== null) {
    return existing;
  }
  const element = document.createElement("div");
  element.id = "comments-status";
  element.className = "third-party-status";
  element.setAttribute("role", "status");
  element.hidden = true;
  if (toggle?.parentElement !== null && toggle?.parentElement !== undefined) {
    toggle.parentElement.appendChild(element);
  } else {
    document.body.appendChild(element);
  }
  return element;
}

function hideToggle(toggle: HTMLElement | null): void {
  if (toggle !== null) {
    toggle.style.display = "none";
  }
}

function invokeLegacyLoader(loader: () => void): boolean {
  try {
    loader();
    return true;
  } catch (error: unknown) {
    console.error("Could not initialize comments", error);
    return false;
  }
}
