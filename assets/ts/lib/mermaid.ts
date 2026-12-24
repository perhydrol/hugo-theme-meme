export interface MermaidThemeOptions {
  themeLight: string;
  themeDark: string;
  useCurrentTheme: boolean;
  initialTheme: string;
}

function resolveMermaidTheme(options: MermaidThemeOptions): string {
  if (!options.useCurrentTheme) {
    return options.initialTheme;
  }
  const current =
    typeof window.getCurrentTheme === "function"
      ? window.getCurrentTheme()
      : options.initialTheme;
  return current === "dark" ? options.themeDark : options.themeLight;
}

export function prepareMermaidDiagrams(): void {
  const blocks = document.querySelectorAll<HTMLElement>(".language-mermaid");
  for (const block of blocks) {
    const parent = block.parentElement;
    const container = parent !== null && parent.tagName === "PRE" ? parent : block;
    const source = block.textContent ?? "";
    const diagram = document.createElement("div");
    diagram.className = "mermaid";
    diagram.textContent = source;
    container.replaceWith(diagram);
  }

  document.querySelectorAll<HTMLElement>(".mermaid").forEach((diagram) => {
    if (!diagram.hasAttribute("data-graph")) {
      diagram.setAttribute("data-graph", diagram.textContent ?? "");
    } else if (!diagram.hasAttribute("data-processed")) {
      diagram.textContent = diagram.getAttribute("data-graph") ?? "";
    }
  });
}

export function createMermaidConfiguration(theme: string): MermaidConfiguration {
  return {
    startOnLoad: false,
    securityLevel: "strict",
    flowchart: {
      useMaxWidth: false,
      htmlLabels: true,
    },
    theme,
  };
}

export function runMermaid(): boolean {
  const api = window.mermaid;
  const configuration = window.mermaidConfig;
  if (api === undefined || configuration === undefined) {
    return false;
  }
  api.initialize(configuration);
  try {
    if (typeof api.run === "function") {
      const result = api.run();
      if (result !== undefined && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).catch((error: unknown) => {
          console.error("Mermaid rendering failed", error);
        });
      }
    } else if (typeof api.init === "function") {
      const result = api.init();
      if (result !== undefined && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).catch((error: unknown) => {
          console.error("Mermaid rendering failed", error);
        });
      }
    }
  } catch (error: unknown) {
    console.error("Mermaid rendering failed", error);
  }
  return true;
}

export function redrawMermaid(theme: string): void {
  const configuration =
    window.mermaidConfig ?? (typeof mermaidConfig === "undefined" ? undefined : mermaidConfig);
  if (configuration === undefined) {
    return;
  }
  document.querySelectorAll<HTMLElement>(".mermaid").forEach((diagram) => {
    const source = diagram.getAttribute("data-graph") ?? diagram.textContent ?? "";
    diagram.setAttribute("data-graph", source);
    diagram.removeAttribute("data-processed");
    diagram.textContent = source;
  });
  configuration.theme = theme;
  window.mermaidConfig = configuration;
  runMermaid();
}

export function initMermaidPage(): void {
  const configElement = document.getElementById("mermaid-config");
  if (!(configElement instanceof HTMLScriptElement)) {
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(configElement.textContent ?? "");
  } catch (error: unknown) {
    console.error("Could not parse Mermaid configuration", error);
    return;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return;
  }
  const record = parsed as Record<string, unknown>;
  const options: MermaidThemeOptions = {
    themeLight:
      typeof record.themeLight === "string" ? record.themeLight : "default",
    themeDark: typeof record.themeDark === "string" ? record.themeDark : "dark",
    useCurrentTheme: record.useCurrentTheme === true,
    initialTheme:
      typeof record.initialTheme === "string" ? record.initialTheme : "default",
  };

  prepareMermaidDiagrams();
  const theme = resolveMermaidTheme(options);
  window.mermaidConfig = createMermaidConfiguration(theme);
  if (window.mermaid === undefined) {
    console.error("Mermaid is not available; diagrams were not rendered.");
    return;
  }
  runMermaid();
}
