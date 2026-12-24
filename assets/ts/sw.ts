/**
 * Network-first service worker for same-origin requests.
 *
 * References:
 * 1. https://developers.google.com/web/fundamentals/primers/service-workers
 * 2. https://developers.google.com/web/fundamentals/instant-and-offline/offline-cookbook
 * 3. https://googlechrome.github.io/samples/service-worker/
 * 4. https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
 * 5. https://serviceworke.rs/
 */

const RUNTIME_CACHE = "runtime";
const worker = self as unknown as ServiceWorkerGlobalScope;

void worker.skipWaiting().catch((error: unknown) => {
    console.error("Service worker could not skip waiting", error);
});

function offlineMiss(): Response {
    return new Response("Offline and not cached", {
        status: 503,
        statusText: "Service Unavailable",
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
}

async function networkFirst(request: Request): Promise<Response> {
    try {
        const networkResponse = await worker.fetch(request);
        if (networkResponse.status === 200) {
            try {
                const cache = await worker.caches.open(RUNTIME_CACHE);
                await cache.put(request, networkResponse.clone());
            } catch (error: unknown) {
                // Cache quota or method restrictions must not hide a good network response.
                console.error("Could not update the runtime cache", error);
            }
        }
        return networkResponse;
    } catch (networkError: unknown) {
        try {
            const cache = await worker.caches.open(RUNTIME_CACHE);
            const cachedResponse = await cache.match(request);
            if (cachedResponse !== undefined) {
                return cachedResponse;
            }
        } catch (cacheError: unknown) {
            console.error("Could not read the runtime cache", cacheError);
        }
        console.error("Network and cache both missed", networkError);
        return offlineMiss();
    }
}

worker.addEventListener("fetch", (event: FetchEvent) => {
    let requestUrl: URL;
    try {
        requestUrl = new URL(event.request.url);
    } catch {
        return;
    }
    if (requestUrl.origin !== worker.location.origin) {
        return;
    }
    event.respondWith(networkFirst(event.request));
});
