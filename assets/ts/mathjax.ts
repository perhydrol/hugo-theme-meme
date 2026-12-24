import { isRecord, onDomReady } from "./lib/dom";
import { loadExternalScript, readJsonConfig } from "./lib/third-party";

interface MathJaxConfig {
  src: string;
  integrity: string;
  disableMenu: boolean;
  fonts: string;
}

interface MathJaxRuntime {
  startup?: { promise?: PromiseLike<unknown> };
  texReset?: () => void;
  typeset?: () => void;
  typesetPromise?: () => PromiseLike<unknown>;
}

interface WindowWithMathJax extends Window {
  MathJax?: Record<string, unknown> & MathJaxRuntime;
}

function readMathJaxConfig(value: unknown): MathJaxConfig | null {
  if (!isRecord(value)) {
    return null;
  }
  const src = value.src;
  if (typeof src !== "string" || src === "") {
    return null;
  }
  return {
    src,
    integrity: typeof value.integrity === "string" ? value.integrity : "",
    disableMenu: value.disableMenu === true,
    fonts: typeof value.fonts === "string" ? value.fonts : "",
  };
}

function resolveFontsPath(src: string, configured: string): string | null {
  if (configured !== "") {
    try {
      return new URL(configured, window.location.href).href.replace(/\/+$/, "");
    } catch {
      return configured;
    }
  }
  try {
    const source = new URL(src, window.location.href);
    if (source.origin === window.location.origin) {
      return new URL("./fonts", source).href.replace(/\/+$/, "");
    }
  } catch {
    return null;
  }
  return null;
}

function createConfiguration(
  disableMenu: boolean,
  fontsPath: string | null,
): Record<string, unknown> {
  const loader: Record<string, unknown> = {
    load: ["[tex]/mhchem"],
    failed: (error: unknown): void => {
      console.error("Could not initialize MathJax", error);
    },
  };
  if (fontsPath !== null) {
    loader.paths = { fonts: fontsPath };
  }
  const configuration: Record<string, unknown> = {
    loader,
    tex: {
      inlineMath: { "[+]": [["$", "$"]] },
      tags: "ams",
      packages: { "[+]": ["mhchem"] },
    },
  };
  if (disableMenu) {
    configuration.options = {
      renderActions: {
        addMenu: [0, "", ""],
      },
    };
  }
  return configuration;
}

async function typeset(runtime: MathJaxRuntime): Promise<void> {
  if (runtime.startup?.promise !== undefined) {
    await runtime.startup.promise;
  }
  if (typeof runtime.typesetPromise === "function") {
    await runtime.typesetPromise();
  } else if (typeof runtime.typeset === "function") {
    runtime.typeset();
  }
}

export function initMathJax(): void {
  onDomReady(() => {
    void initialize();
  });
}

async function initialize(): Promise<void> {
  const config = readMathJaxConfig(readJsonConfig("mathjax-config"));
  if (config === null) {
    return;
  }
  const scope = window as WindowWithMathJax;
  try {
    if (scope.MathJax === undefined) {
      scope.MathJax = createConfiguration(
        config.disableMenu,
        resolveFontsPath(config.src, config.fonts),
      );
      await loadExternalScript({
        src: config.src,
        integrity: config.integrity,
        crossOrigin: "anonymous",
      });
      if (scope.MathJax === undefined) {
        throw new Error("MathJax did not publish its runtime");
      }
      await typeset(scope.MathJax);
    } else {
      const runtime = scope.MathJax;
      if (typeof runtime.texReset === "function") {
        runtime.texReset();
      }
      await typeset(runtime);
    }
  } catch (error: unknown) {
    console.error("Could not initialize MathJax", error);
  }
}
