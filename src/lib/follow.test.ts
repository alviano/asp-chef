import {expect, test, vi} from "vitest";
import {follow_page} from "$lib/follow";

test("places while something happens, and not when the page is still", async () => {
    const place = vi.fn();
    const stop = follow_page(place);
    await new Promise(done => setTimeout(done, 700));
    const calls = place.mock.calls.length;
    expect(calls).toBeGreaterThan(3);
    await new Promise(done => setTimeout(done, 200));
    expect(place).toHaveBeenCalledTimes(calls);

    document.body.append(document.createElement('p'));      // the page changes
    await vi.waitFor(() => expect(place.mock.calls.length).toBeGreaterThan(calls));
    stop();
    const end = place.mock.calls.length;
    window.dispatchEvent(new Event('scroll'));
    await new Promise(done => setTimeout(done, 100));
    expect(place).toHaveBeenCalledTimes(end);
});
