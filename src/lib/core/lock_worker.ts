// What gives a worker something of the origin of the app: databases and caches, the other pages, and `blob:` addresses, whose
// pages have the origin of the app, and could read the API keys and tokens if the user opens one (e.g., with Open URLs).
// Another worker would have them again.
const OF_THE_ORIGIN = ['indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'cookieStore'];

/** Take from a web worker, before it runs any code, what the code of a recipe must not have. */
export function lock_worker(scope: any) {
    const remove = (object: any, names: string[]) => {
        for (const name of names) {
            for (let owner = object; owner; owner = Object.getPrototypeOf(owner)) {
                delete owner[name];
            }
            if (object?.[name] !== undefined) {
                throw new Error(`${name} cannot be removed`);
            }
        }
    };
    remove(scope, OF_THE_ORIGIN);
    remove(scope.URL, ['createObjectURL']);
    remove(scope.navigator, ['serviceWorker', 'storage']);
}
