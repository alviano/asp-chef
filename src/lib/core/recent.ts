/**
 * What was downloaded in the last minutes. A change of the input runs all the recipe again, and the files on GitHub
 * would be asked again to its API, which accepts 60 requests per hour (see `fetch_github` in helpers.ts).
 */
export class RecentDownloads {
    private readonly entries = new Map<string, { time: number, value: Promise<unknown> }>();

    constructor(
        private readonly max_age = 5 * 60 * 1000,
        private readonly max_entries = 200,
        private readonly now = () => Date.now(),
    ) {}

    /**
     * The value of `load`, or the one of a recent call with the same key, also if still in progress. Failures are not
     * kept. The values are shared: don't change them.
     * As for the cache of the browser, `policy` can ask for fresh values.
     */
    get<T>(key: string, load: () => Promise<T>, policy: RequestCache = 'default'): Promise<T> {
        if (policy === 'no-store') {
            return load();
        }
        const entry = this.entries.get(key);
        if (entry && !['reload', 'no-cache'].includes(policy) && this.now() - entry.time < this.max_age) {
            return entry.value as Promise<T>;
        }
        const value = load();
        this.entries.delete(key);   // to be the last one
        this.entries.set(key, { time: this.now(), value });
        value.catch(() => {
            if (this.entries.get(key)?.value === value) {
                this.entries.delete(key);
            }
        });
        if (this.entries.size > this.max_entries) {
            this.entries.delete(this.entries.keys().next().value);
        }
        return value;
    }

    clear() {
        this.entries.clear();
    }
}
