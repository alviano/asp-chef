// What the app saves in the browser: settings, registered operations, API keys and tokens, and the models of the
// local AI assistant (with its service worker)

/** Erase everything saved by this site. What cannot be erased (e.g., a storage not supported) does not stop the rest. */
export async function erase_saved_data() {
    const names = document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(name => name);
    for (const name of names) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
    await Promise.allSettled([
        (async () => Promise.all((await navigator.serviceWorker.getRegistrations()).map(worker => worker.unregister())))(),
        (async () => Promise.all((await caches.keys()).map(name => caches.delete(name))))(),
        (async () => Promise.all((await indexedDB.databases()).map(({ name }) => new Promise<void>(resolve => {
            const request = indexedDB.deleteDatabase(name);
            // blocked: it is deleted when the other tabs using it are closed
            request.onsuccess = request.onerror = request.onblocked = () => resolve();
        }))))(),
    ]);
    // last: nothing is awaited between this and leaving the page
    sessionStorage.clear();
    localStorage.clear();
}
