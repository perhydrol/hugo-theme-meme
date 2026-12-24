import { isRecord, onDomReady } from "./lib/dom";
import { loadExternalScript, readJsonConfig } from "./lib/third-party";

interface MathJaxConfig {
  src: string;
  integrity: string;
  disableMenu: boolean;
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
  };
}

function createConfiguration(disableMenu: boolean): Record<string, unknown> {
  const configuration: Record<string, unknown> = {
    loader: {
      load: ["[tex]/mhchem"],
    },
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
      scope.MathJax = createConfiguration(config.disableMenu);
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
