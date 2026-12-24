export interface ExternalScriptOptions {
  src: string;
  integrity?: string;
  crossOrigin?: string;
  attributes?: Record<string, string>;
  parent?: HTMLElement;
  timeoutMs?: number;
  async?: boolean;
  defer?: boolean;
}

export interface StatusStrings {
  loading: string;
  failed: string;
  retry: string;
}

export interface StatusUi {
  setLoading(): void;
  showError(): void;
  clear(): void;
}

export function readJsonConfig(id: string): unknown {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLScriptElement)) {
    return null;
  }
  try {
    return JSON.parse(element.textContent ?? "") as unknown;
  } catch (error: unknown) {
    console.error(`Could not parse configuration ${id}`, error);
    return null;
  }
}

export function loadExternalScript(options: ExternalScriptOptions): Promise<HTMLScriptElement> {
  const script = document.createElement("script");
  script.src = options.src;
  script.async = options.async ?? true;
  if (options.defer === true) {
    script.defer = true;
  }
  if (options.integrity !== undefined && options.integrity !== "") {
    script.integrity = options.integrity;
  }
  if (options.crossOrigin !== undefined && options.crossOrigin !== "") {
    script.crossOrigin = options.crossOrigin;
  } else if (options.integrity !== undefined && options.integrity !== "") {
    script.crossOrigin = "anonymous";
  }
  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    script.setAttribute(name, value);
  }

  const parent = options.parent ?? document.head;
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer: number | undefined;
    const cleanup = (): void => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
    const fail = (message: string): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      script.remove();
      reject(new Error(message));
    };
    const onLoad = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(script);
    };
    const onError = (): void => {
      fail(`Failed to load script: ${options.src}`);
    };

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);
    if (options.timeoutMs !== undefined && options.timeoutMs > 0) {
      timer = window.setTimeout(() => {
        fail(`Timed out loading script: ${options.src}`);
      }, options.timeoutMs);
    }
    parent.appendChild(script);
  });
}

export function createStatusUi(
  container: HTMLElement,
  strings: StatusStrings,
  onRetry: () => void,
): StatusUi {
  container.hidden = true;
  let retryButton: HTMLButtonElement | null = null;

  const getRetryButton = (): HTMLButtonElement => {
    if (retryButton !== null) {
      return retryButton;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "third-party-retry";
    button.textContent = strings.retry;
    button.addEventListener("click", () => {
      onRetry();
    });
    retryButton = button;
    return button;
  };

  return {
    setLoading(): void {
      container.hidden = false;
      container.textContent = strings.loading;
    },
    showError(): void {
      container.hidden = false;
      container.textContent = strings.failed;
      container.appendChild(getRetryButton());
    },
    clear(): void {
      container.hidden = true;
      container.textContent = "";
    },
  };
}
