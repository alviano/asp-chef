import { describe, expect, it } from 'vitest';
import options, { EXTERNAL_SCRIPTS } from '../../sveltekit.options.js';

// what the app loads from a CDN must have a fixed version: otherwise a new release runs in the app untested
const PACKAGE_URL = /https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|esm\.run|esm\.sh)\/((?:@[\w.-]+\/)?[\w.-]+)(@[^/'"`\s]+)?/g;

function unpinned(source: string): string[] {
    return [...source.matchAll(PACKAGE_URL)].filter(([, , version]) => !/^@\d+\.\d+\.\d+/.test(version ?? '')).map(([url]) => url);
}

describe('libraries from CDNs', () => {
    it('recognizes URLs without a fixed version', () => {
        expect(unpinned('import("https://esm.run/a@1.2.3/x.js"); "https://unpkg.com/@s/b@1.0.0/x.css"')).toEqual([]);
        expect(unpinned('"https://unpkg.com/a@latest/x.css" "https://cdn.jsdelivr.net/npm/b/x.mjs" "https://esm.run/@s/c@2"'))
            .toEqual(['https://unpkg.com/a@latest', 'https://cdn.jsdelivr.net/npm/b', 'https://esm.run/@s/c@2']);
    });

    const sources = import.meta.glob<string>(['/src/**/*.{ts,js,svelte,css,html}', '!/src/**/*.test.ts'],
        { eager: true, query: '?raw', import: 'default' });

    it('have a fixed version', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(300);
        expect(Object.entries(sources).flatMap(([file, source]) => unpinned(source).map(url => `${file}: ${url}`))).toEqual([]);
        expect(unpinned(EXTERNAL_SCRIPTS.join(' '))).toEqual([]);
    });

    it('are the only scripts of other sites that the policy of the page allows', () => {
        const used = Object.values(sources).flatMap(source => [...source.matchAll(PACKAGE_URL)]
            .map(({ index }) => source.slice(index).match(/^[^'"`\s]+/)![0]));
        const loaded_by_minizinc = EXTERNAL_SCRIPTS.filter(url => url.endsWith('/minizinc-worker.js'));
        expect([...new Set(used), ...loaded_by_minizinc].sort()).toEqual([...EXTERNAL_SCRIPTS].sort());
        const [worker] = loaded_by_minizinc;
        expect(EXTERNAL_SCRIPTS).toContain(worker.replace('minizinc-worker.js', 'minizinc.mjs'));     // the same version
        expect(options!.csp!.directives!['script-src']).toEqual(['self', 'unsafe-eval', ...EXTERNAL_SCRIPTS]);
    });
});
