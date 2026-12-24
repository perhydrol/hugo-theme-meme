// Reactive dark mode with three preferences: light -> dark -> system.
// References:
// https://web.dev/prefers-color-scheme/#reacting-on-dark-mode-changes
// https://twitter.com/ChromeDevTools/status/1197175265643745282

import { onDomReady } from "./lib/dom";

export interface DarkModeOptions {
    overrideSystemPreferences: boolean;
    defaultTheme: string;
    themeColor: string;
    themeColorDark: string;
    enableUtterances: boolean;
    utterancesTheme: string;
    utterancesThemeDark: string;
    enableGiscus: boolean;
    giscusTheme: string;
    giscusThemeDark: string;
    mermaidTheme: string;
    mermaidThemeDark: string;
}

export interface DarkModeController {
    getCurrentTheme(): string;
    getUserPreference(): string;
    isThemeSwitchingAllowed(): boolean;
    updateThemeIcons(preference: string): void;
    cycleTheme(): void;
    changeMode(): void;
}

function readStoredPreference(): string | null {
    try {
        return window.localStorage.getItem("theme");
    } catch (error: unknown) {
        console.error("Could not read the saved theme preference", error);
        return null;
    }
}

function writeStoredPreference(preference: string): void {
    try {
        window.localStorage.setItem("theme", preference);
    } catch (error: unknown) {
        console.error("Could not save the theme preference", error);
    }
}

/**
 * Apply the saved preference synchronously, before first paint. Also installs
 * the cross-tab and system-preference listeners. Interaction is attached
 * separately by initDarkModeInteraction once the DOM is ready.
 */
export function initDarkModeEarly(options: DarkModeOptions): DarkModeController {
    const defaultTheme = options.defaultTheme || "light";

    function shouldOverrideSystemPreferences(): boolean {
        return options.overrideSystemPreferences;
    }

    function isThemeSwitchingAllowed(): boolean {
        return !shouldOverrideSystemPreferences();
    }

    function getUserPreference(): string {
        if (shouldOverrideSystemPreferences()) {
            return defaultTheme;
        }
        return readStoredPreference() || "system";
    }

    function getSystemPreference(): string {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    function getCurrentTheme(): string {
        return (
            document.documentElement.getAttribute("data-theme") || getSystemPreference()
        );
    }

    function changeModeMeta(theme: string): void {
        document.documentElement.setAttribute("data-theme", theme);
    }

    function updateThemeIcons(preference: string): void {
        const icons = document.querySelectorAll<HTMLElement | SVGElement>(
            ".theme-icon-light, .theme-icon-dark, .theme-icon-system",
        );
        icons.forEach((icon) => {
            icon.style.display = "none";
        });

        const selected = shouldOverrideSystemPreferences()
            ? defaultTheme
            : preference;
        const iconToShow = document.querySelector<HTMLElement | SVGElement>(
            `.theme-icon-${selected}`,
        );
        if (iconToShow !== null) {
            iconToShow.style.display = "inline-block";
        }
    }

    function applyThemeFromPreference(preference: string): void {
        let actualTheme: string;
        if (shouldOverrideSystemPreferences()) {
            actualTheme = defaultTheme;
        } else if (preference === "system") {
            actualTheme = getSystemPreference();
        } else {
            actualTheme = preference;
        }
        changeModeMeta(actualTheme);
        updateThemeIcons(preference);
    }

    function cycleTheme(): void {
        if (!isThemeSwitchingAllowed()) {
            return;
        }
        const currentPreference = getUserPreference();
        let newPreference: string;
        switch (currentPreference) {
            case "light":
                newPreference = "dark";
                break;
            case "dark":
                newPreference = "system";
                break;
            case "system":
            default:
                newPreference = "light";
                break;
        }
        writeStoredPreference(newPreference);
        applyThemeFromPreference(newPreference);
    }

    function changeMode(): void {
        const isDark = getCurrentTheme() === "dark";

        document
            .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
            ?.setAttribute("content", isDark ? options.themeColorDark : options.themeColor);

        if (options.enableUtterances) {
            const changeUtterancesTheme = (theme: string): void => {
                const iframe = document.querySelector<HTMLIFrameElement>(".utterances-frame");
                if (iframe !== null) {
                    iframe.contentWindow?.postMessage(
                        { type: "set-theme", theme },
                        "https://utteranc.es",
                    );
                }
            };
            changeUtterancesTheme(
                isDark ? options.utterancesThemeDark : options.utterancesTheme,
            );
        }

        if (options.enableGiscus) {
            const changeGiscusTheme = (theme: string): void => {
                const iframe = document.querySelector<HTMLIFrameElement>("iframe.giscus-frame");
                if (iframe !== null) {
                    iframe.contentWindow?.postMessage(
                        { giscus: { setConfig: { theme } } },
                        "https://giscus.app",
                    );
                }
            };
            changeGiscusTheme(isDark ? options.giscusThemeDark : options.giscusTheme);
        }

        // Mermaid 8 publishes its configuration as a top-level const in the
        // stock template. The migrated template also sets window.mermaidConfig;
        // the bare-name fallback keeps site overrides written in the old shape.
        const mermaidConfiguration =
            window.mermaidConfig ??
            (typeof mermaidConfig === "undefined" ? undefined : mermaidConfig);
        if (mermaidConfiguration !== undefined) {
            const diagrams = document.querySelectorAll<HTMLElement>(".mermaid");
            diagrams.forEach((diagram) => {
                if (diagram.getAttribute("data-processed")) {
                    diagram.removeAttribute("data-processed");
                    diagram.innerHTML = diagram.getAttribute("data-graph") ?? "";
                } else {
                    diagram.setAttribute("data-graph", diagram.textContent ?? "");
                }
            });

            mermaidConfiguration.theme = isDark
                ? options.mermaidThemeDark
                : options.mermaidTheme;
            const mermaidApi = window.mermaid;
            if (mermaidApi !== undefined) {
                mermaidApi.initialize(mermaidConfiguration);
                mermaidApi.init();
            }
        }
    }

    // Apply the initial preference synchronously. No DOMContentLoaded wait here.
    applyThemeFromPreference(getUserPreference());

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (getUserPreference() === "system" && isThemeSwitchingAllowed()) {
            applyThemeFromPreference("system");
            changeMode();
        }
    });

    // Sync across tabs. Storage events never fire in the tab that wrote the value.
    window.addEventListener("storage", (event) => {
        if (event.key !== "theme") {
            return;
        }
        if (isThemeSwitchingAllowed()) {
            applyThemeFromPreference(event.newValue || "system");
            changeMode();
        }
    });

    // Comment templates and custom scripts previously called these globals.
    window.getCurrentTheme = getCurrentTheme;
    window.changeMode = changeMode;

    return {
        getCurrentTheme,
        getUserPreference,
        isThemeSwitchingAllowed,
        updateThemeIcons,
        cycleTheme,
        changeMode,
    };
}

export function initDarkModeInteraction(controller: DarkModeController): void {
    onDomReady(() => {
        controller.changeMode();
        controller.updateThemeIcons(controller.getUserPreference());

        const themeSwitcher = document.getElementById("theme-switcher");
        if (themeSwitcher === null) {
            return;
        }
        themeSwitcher.addEventListener("click", (event) => {
            event.preventDefault();
            if (controller.isThemeSwitchingAllowed()) {
                controller.cycleTheme();
                controller.changeMode();
            }
        });
    });
}
