import { onDomReady } from "./lib/dom";
import { initMermaidPage } from "./lib/mermaid";

export function initMermaid(): void {
  onDomReady(() => {
    initMermaidPage();
  });
}
