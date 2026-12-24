import { isRecord, onDomReady } from "./lib/dom";
import { loadExternalScript, readJsonConfig } from "./lib/third-party";

interface KatexConfig {
  core: string;
  coreIntegrity: string;
  mhchem: string;
  mhchemIntegrity: string;
  autoRender: string;
  autoRenderIntegrity: string;
}

interface RenderMathInElement {
  (
    element: HTMLElement,
    options: { delimiters: Array<{ left: string; right: string; display: boolean }> },
  ): void;
}

function readKatexConfig(value: unknown): KatexConfig | null {
  if (!isRecord(value)) {
    return null;
  }
  const fields = [
    "core",
    "coreIntegrity",
    "mhchem",
    "mhchemIntegrity",
    "autoRender",
    "autoRenderIntegrity",
  ] as const;
  const result: Record<string, string> = {};
  for (const field of fields) {
    const fieldValue = value[field];
    if (typeof fieldValue !== "string") {
      return null;
    }
    result[field] = fieldValue;
  }
  return result as unknown as KatexConfig;
}

export function initKatex(): void {
  onDomReady(() => {
    void renderPage();
  });
}

async function renderPage(): Promise<void> {
  const config = readKatexConfig(readJsonConfig("katex-config"));
  if (config === null) {
    return;
  }
  const scope = window as unknown as { renderMathInElement?: RenderMathInElement };
  try {
    if (typeof scope.renderMathInElement !== "function") {
      await loadExternalScript({
        src: config.core,
        integrity: config.coreIntegrity,
        crossOrigin: "anonymous",
      });
      await loadExternalScript({
        src: config.mhchem,
        integrity: config.mhchemIntegrity,
        crossOrigin: "anonymous",
      });
      await loadExternalScript({
        src: config.autoRender,
        integrity: config.autoRenderIntegrity,
        crossOrigin: "anonymous",
      });
    }
    if (typeof scope.renderMathInElement !== "function") {
      throw new Error("KaTeX auto-render did not publish renderMathInElement");
    }
    scope.renderMathInElement(document.body, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
      ],
    });
  } catch (error: unknown) {
    console.error("Could not initialize KaTeX", error);
  }
}
