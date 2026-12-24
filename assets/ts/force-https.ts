export function initForceHttps(host: string): void {
    if (window.location.host === host && window.location.protocol !== "https:") {
        window.location.protocol = "https";
    }
}
