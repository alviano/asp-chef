const QUIET = 3000, AT_MOST = 15000;     // ms

/** What can scroll the element, outside the chat. */
function scroller_of(element: Element): Element {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
            return parent;
        }
    }
    return document.scrollingElement;
}

/**
 * The element stays where it is on the screen while the recipe above it changes, and while its new ingredients draw what they
 * have (also some seconds later, as a graph), until the user scrolls or uses something.
 */
export function keep_place(element: Element) {
    const top = element.getBoundingClientRect().top;
    const start = performance.now();
    let moved_at = start;
    const user = new AbortController();
    for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(name, event => {
            if (name !== 'keydown' || !element.contains(event.target as Node)) {     // the next question can be written
                user.abort();
            }
        }, {signal: user.signal, capture: true, passive: true});
    }
    const check = (now: number) => {
        if (user.signal.aborted || !element.isConnected || now - moved_at > QUIET || now - start > AT_MOST) {
            user.abort();
            return;
        }
        const moved = element.getBoundingClientRect().top - top;
        if (Math.abs(moved) >= 1) {
            const scroller = scroller_of(element);
            const before = scroller.scrollTop;
            scroller.scrollTop += moved;
            if (scroller.scrollTop !== before) {     // otherwise it is at an end
                moved_at = now;
            }
        }
        requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
}
