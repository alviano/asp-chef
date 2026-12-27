// How the chat of the assistants shows the answers.
import {Utils} from "$lib/utils";

/**
 * Markdown of a model to HTML, without images: the browser would load them at once, and the address can carry data to
 * any server (e.g., asked by a text hidden in the input). A link takes their place: the user sees where it goes.
 */
export function render_message(content: string): string {
    const html = Utils.render_markdown(content);
    if (!/<img|style=/i.test(html)) {
        return html;
    }
    const page = new DOMParser().parseFromString(html, 'text/html');       // loads nothing
    for (const image of page.querySelectorAll('img')) {
        const src = image.getAttribute('src') ?? '';
        const link = page.createElement(image.closest('a') ? 'span' : 'a');
        link.textContent = `[image: ${image.getAttribute('alt') || src}]`;
        if (link.tagName === 'A') {
            link.setAttribute('href', src);
            link.setAttribute('title', src);
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noreferrer');
        }
        image.replaceWith(link);
    }
    for (const element of page.querySelectorAll('[style]')) {
        if (/url|image|\\/i.test(element.getAttribute('style'))) {
            element.removeAttribute('style');
        }
    }
    return page.body.innerHTML;
}

/** Give the last value to `update` at most every `ms`: rendering a long answer at each word keeps the processor busy. */
export function paced<T>(update: (value: T) => void, ms = 100) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last: {value: T} | undefined;
    const flush = () => {
        clearTimeout(timer);
        timer = undefined;
        const waiting = last;
        last = undefined;
        if (waiting) {
            update(waiting.value);
        }
    };
    return {
        set(value: T) {
            last = {value};
            timer ??= setTimeout(flush, ms);
        },
        flush,
    };
}
