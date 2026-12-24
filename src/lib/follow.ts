// What is drawn over the page (the dashed lines, the rounded buttons) follows it: many things move it (scrolling, sizes,
// animations, dragging). It is placed before each frame while something happens, and not when the page is still.
const QUIET = 500;      // ms after the last event: longer than the animations

const places = new Set<() => void>();
const events = ['scroll', 'resize', 'pointerover', 'pointerdown', 'pointerup', 'keydown', 'input', 'load', 'transitionrun', 'animationstart'];
let frame = 0;
let last_event = 0;
let observer: MutationObserver | undefined;

function follow() {
    for (const place of places) {
        place();
    }
    frame = performance.now() - last_event < QUIET ? requestAnimationFrame(follow) : 0;
}

function wake() {
    last_event = performance.now();
    frame ||= requestAnimationFrame(follow);
}

const dragging = (event: PointerEvent) => event.buttons && wake();

/** Calls `place` before each frame in which the page may move; returns the function that ends it. */
export function follow_page(place: () => void): () => void {
    if (places.size === 0) {
        events.forEach(event => window.addEventListener(event, wake, {capture: true, passive: true}));
        window.addEventListener('pointermove', dragging, {capture: true, passive: true});
        observer = new MutationObserver(wake);
        observer.observe(document.body, {subtree: true, childList: true, attributes: true, characterData: true});
    }
    places.add(place);
    wake();
    return () => {
        places.delete(place);
        if (places.size === 0) {
            events.forEach(event => window.removeEventListener(event, wake, {capture: true}));
            window.removeEventListener('pointermove', dragging, {capture: true});
            observer?.disconnect();
            cancelAnimationFrame(frame);
            frame = 0;
        }
    };
}
