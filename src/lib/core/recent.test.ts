import { describe, expect, it } from 'vitest';
import { RecentDownloads } from './recent';

function setup(max_entries = 10) {
    const clock = { time: 0 };
    let calls = 0;
    const recent = new RecentDownloads(1000, max_entries, () => clock.time);
    return { clock, recent, load: async () => ++calls };
}

describe('recent downloads', () => {
    it('are not repeated, until they are old', async () => {
        const { clock, recent, load } = setup();
        expect(await recent.get('a', load)).toBe(1);
        clock.time = 999;
        expect(await recent.get('a', load)).toBe(1);
        expect(await recent.get('b', load)).toBe(2);
        clock.time = 1000;
        expect(await recent.get('a', load)).toBe(3);
    });

    it('are shared while in progress', async () => {
        const { recent, load } = setup();
        expect(await Promise.all([recent.get('a', load), recent.get('a', load)])).toEqual([1, 1]);
    });

    it('are repeated after a failure', async () => {
        const { recent, load } = setup();
        await expect(recent.get('a', async () => { throw new Error('refused'); })).rejects.toThrow('refused');
        expect(await recent.get('a', load)).toBe(1);
    });

    it('follow the cache policy', async () => {
        const { recent, load } = setup();
        await recent.get('a', load);
        expect(await recent.get('a', load, 'force-cache')).toBe(1);
        expect(await recent.get('a', load, 'no-store')).toBe(2);
        expect(await recent.get('a', load)).toBe(1);        // not updated by no-store
        expect(await recent.get('a', load, 'reload')).toBe(3);
        expect(await recent.get('a', load, 'no-cache')).toBe(4);
        expect(await recent.get('a', load)).toBe(4);
    });

    it('are forgotten on request, and when they are too many', async () => {
        const { recent, load } = setup(2);
        for (const key of ['a', 'b', 'c']) {
            await recent.get(key, load);
        }
        expect(await recent.get('b', load)).toBe(2);
        expect(await recent.get('a', load)).toBe(4);
        recent.clear();
        expect(await recent.get('a', load)).toBe(5);
    });
});
