declare module "@params" {
    export interface SearchStrings {
        none: string;
        one: string;
        other: string;
    }

    export interface HeaderOptions {
        autoHide: boolean;
    }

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

    export interface CommentsOptions {
        autoLoad: boolean;
    }

    export interface CopyOptions {
        copyText: string;
        copiedText: string;
        errorText: string;
        autoHide: boolean;
        clipboardSource: string;
    }

    export interface LunrSearchOptions {
        language: string;
        indexUrl: string;
        enableNavToggle: boolean;
        strings: SearchStrings;
    }

    export interface AlgoliaSearchOptions {
        appId: string;
        apiKey: string;
        indexName: string;
        enableNavToggle: boolean;
        strings: SearchStrings;
    }

    export interface FedishareOptions {
        nodeinfoTimeoutMs: number;
    }

    export interface ThemeParams {
        forceHttpsHost: string;
        header: HeaderOptions;
        darkMode: DarkModeOptions;
        comments: CommentsOptions;
        copy: CopyOptions;
        lunr: LunrSearchOptions;
        algolia: AlgoliaSearchOptions;
        fedishare: FedishareOptions;
    }

    export const forceHttpsHost: ThemeParams["forceHttpsHost"];
    export const header: ThemeParams["header"];
    export const darkMode: ThemeParams["darkMode"];
    export const comments: ThemeParams["comments"];
    export const copy: ThemeParams["copy"];
    export const lunr: ThemeParams["lunr"];
    export const algolia: ThemeParams["algolia"];
    export const fedishare: ThemeParams["fedishare"];
}
