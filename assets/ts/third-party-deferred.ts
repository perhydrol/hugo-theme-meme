import { isRecord, onDomReady } from "./lib/dom";
import {
  createStatusUi,
  loadExternalScript,
  readJsonConfig,
  type StatusStrings,
  type StatusUi,
} from "./lib/third-party";

interface DeferredService {
  kind: string;
  src: string;
  id?: string;
  client?: string;
  autoAds?: boolean;
  adUnits?: boolean;
}

interface ServiceEntry {
  service: DeferredService;
  loaded: boolean;
  initialized: boolean;
  load: () => Promise<void>;
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

function boolField(record: Record<string, unknown>, key: string): boolean {
  return record[key] === true;
}

function parseStrings(value: unknown): StatusStrings {
  const record = isRecord(value) ? value : {};
  return {
    loading: stringField(record, "loading") || "Loading...",
    failed: stringField(record, "failed") || "Could not load third-party content.",
    retry: stringField(record, "retry") || "Retry",
  };
}

function parseServices(value: unknown): DeferredService[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const services: DeferredService[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const kind = stringField(item, "kind");
    const src = stringField(item, "src");
    if (kind === "" || src === "") {
      continue;
    }
    services.push({
      kind,
      src,
      id: stringField(item, "id"),
      client: stringField(item, "client"),
      autoAds: boolField(item, "autoAds"),
      adUnits: boolField(item, "adUnits"),
    });
  }
  return services;
}

function initGoogleAnalytics(service: DeferredService): void {
  const w = window as unknown as {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  };
  w.dataLayer = w.dataLayer ?? [];
  if (w.gtag === undefined) {
    w.gtag = function (...args: unknown[]): void {
      w.dataLayer?.push(args);
    };
  }
  const gtag = w.gtag;
  if (gtag === undefined) {
    return;
  }
  gtag("js", new Date());
  gtag("config", service.id ?? "");
}

function initYandexMetrika(service: DeferredService): void {
  const w = window as unknown as {
    ym?: ((...args: unknown[]) => void) & { a?: unknown[]; l?: number };
  };
  if (w.ym === undefined) {
    const queue: ((...args: unknown[]) => void) & { a?: unknown[]; l?: number } = function (
      ...args: unknown[]
    ): void {
      queue.a?.push(args);
    };
    queue.a = [];
    queue.l = Date.now();
    w.ym = queue;
  }
  w.ym(service.id ?? "", "init", {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
  });
}

function initAdsenseAfterLoad(service: DeferredService): void {
  const w = window as unknown as { adsbygoogle?: unknown[] };
  w.adsbygoogle = w.adsbygoogle ?? [];
  const queue = w.adsbygoogle;
  if (service.autoAds && service.client !== undefined && service.client !== "") {
    queue.push({
      google_ad_client: service.client,
      enable_page_level_ads: true,
    });
  }
  if (service.adUnits) {
    const units = document.querySelectorAll(".adsbygoogle");
    if (units.length > 0) {
      for (let index = 0; index < units.length; index += 1) {
        queue.push({});
      }
    } else {
      queue.push({});
    }
  }
}

function createEntry(service: DeferredService): ServiceEntry {
  const entry: ServiceEntry = {
    service,
    loaded: false,
    initialized: false,
    load: async (): Promise<void> => {
      if (!entry.initialized) {
        entry.initialized = true;
        if (service.kind === "google-analytics") {
          initGoogleAnalytics(service);
        } else if (service.kind === "yandex-metrika") {
          initYandexMetrika(service);
        } else if (service.kind === "adsense") {
          const w = window as unknown as { adsbygoogle?: unknown[] };
          w.adsbygoogle = w.adsbygoogle ?? [];
        }
      }
      await loadExternalScript({ src: service.src, parent: document.head });
      if (service.kind === "adsense") {
        initAdsenseAfterLoad(service);
      }
    },
  };
  return entry;
}

export function initThirdPartyDeferred(): void {
  onDomReady(() => {
    const raw = readJsonConfig("third-party-deferred-config");
    if (!isRecord(raw)) {
      return;
    }
    const services = parseServices(raw.services);
    const buttonElement = document.getElementById("third-party-load-button");
    const status = document.getElementById("third-party-status");
    if (
      services.length === 0 ||
      !(buttonElement instanceof HTMLButtonElement) ||
      !(status instanceof HTMLElement)
    ) {
      return;
    }
    const button: HTMLButtonElement = buttonElement;
    const entries = services.map(createEntry);
    let loading = false;
    let statusUi: StatusUi;

    async function loadPending(): Promise<void> {
      if (loading) {
        return;
      }
      const pending = entries.filter((entry) => !entry.loaded);
      if (pending.length === 0) {
        button.hidden = true;
        statusUi.clear();
        return;
      }
      loading = true;
      button.disabled = true;
      statusUi.setLoading();
      const results = await Promise.allSettled(
        pending.map(async (entry) => {
          await entry.load();
          entry.loaded = true;
        }),
      );
      loading = false;
      button.disabled = false;
      let failed = false;
      for (const result of results) {
        if (result.status === "rejected") {
          failed = true;
          console.error("Could not load deferred third-party service", result.reason);
        }
      }
      if (failed) {
        statusUi.showError();
        return;
      }
      button.hidden = true;
      statusUi.clear();
    }

    statusUi = createStatusUi(status, parseStrings(raw.strings), () => {
      void loadPending();
    });
    button.addEventListener("click", () => {
      void loadPending();
    });
  });
}
