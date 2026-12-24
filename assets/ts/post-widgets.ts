import { isRecord, onDomReady } from "./lib/dom";
import { loadExternalScript, readJsonConfig } from "./lib/third-party";

interface MediumZoomConfig {
  src: string;
  integrity: string;
}

interface QrCodeConfig {
  data: string;
}

interface QrCodeInstance {
  addData(data: string): void;
  make(): void;
  createDataURL(): string;
  createImgTag(): string;
}

interface QrCodeStatic {
  (typeNumber: number, errorCorrectionLevel: string): QrCodeInstance;
  stringToBytes?: unknown;
  stringToBytesFuncs?: Record<string, unknown>;
}

interface MediumZoomStatic {
  (images: Element[], options: { background: string }): unknown;
}

function readMediumZoomConfig(value: unknown): MediumZoomConfig | null {
  if (!isRecord(value) || typeof value.src !== "string" || value.src === "") {
    return null;
  }
  return {
    src: value.src,
    integrity: typeof value.integrity === "string" ? value.integrity : "",
  };
}

function readQrCodeConfig(value: unknown): QrCodeConfig | null {
  if (!isRecord(value) || typeof value.data !== "string" || value.data === "") {
    return null;
  }
  return { data: value.data };
}

async function initMediumZoom(): Promise<void> {
  const config = readMediumZoomConfig(readJsonConfig("medium-zoom-config"));
  if (config === null) {
    return;
  }
  const scope = window as unknown as { mediumZoom?: MediumZoomStatic };
  try {
    if (typeof scope.mediumZoom !== "function") {
      await loadExternalScript({
        src: config.src,
        integrity: config.integrity,
        crossOrigin: "anonymous",
      });
    }
    if (typeof scope.mediumZoom !== "function") {
      throw new Error("medium-zoom did not publish its constructor");
    }
    const images = Array.from(document.querySelectorAll("div.post-body img")).filter(
      (node) => node.parentElement?.tagName !== "A",
    );
    scope.mediumZoom(images, {
      background: "hsla(var(--color-bg-h), var(--color-bg-s), var(--color-bg-l), 0.95)",
    });
  } catch (error: unknown) {
    console.error("Could not initialize medium-zoom", error);
  }
}

function initQrCode(): void {
  const config = readQrCodeConfig(readJsonConfig("qrcode-config"));
  const target = document.getElementById("qrcode-img");
  if (config === null || target === null) {
    return;
  }
  const scope = window as unknown as {
    qrcode?: QrCodeStatic;
  };
  const qrcodeApi = scope.qrcode;
  if (typeof qrcodeApi !== "function" || qrcodeApi.stringToBytesFuncs === undefined) {
    console.error("qrcode-generator is not available");
    return;
  }
  try {
    const encoder = qrcodeApi.stringToBytesFuncs["UTF-8"];
    if (encoder !== undefined) {
      qrcodeApi.stringToBytes = encoder;
    }
    const qr = qrcodeApi(0, "L");
    qr.addData(config.data);
    qr.make();
    const img = document.createElement("img");
    img.src = qr.createDataURL();
    img.alt = "";
    target.replaceChildren(img);
  } catch (error: unknown) {
    console.error("Could not render the QR code", error);
  }
}

export function initPostWidgets(): void {
  onDomReady(() => {
    void initMediumZoom();
    initQrCode();
  });
}
