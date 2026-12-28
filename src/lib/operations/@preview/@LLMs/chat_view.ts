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

export type ChatRow = {type: 'message', index: number} | {type: 'steps', index: number, indexes: number[], label: string};

/** The messages as they are shown: what the model and ASP Chef told each other before an answer is one row. */
export function rows_of(messages: {role: string, content: string, step?: string}[]): ChatRow[] {
    const rows: ChatRow[] = [];
    messages.forEach(({role, content, step}, index) => {
        if (!step && !(role === 'user' && content.startsWith('SYSTEM:'))) {
            rows.push({type: 'message', index});
            return;
        }
        const last = rows.at(-1);
        if (last?.type === 'steps') {
            last.indexes.push(index);
        } else {
            rows.push({type: 'steps', index, indexes: [index], label: ''});
        }
    });
    for (const row of rows) {
        if (row.type === 'steps') {
            const times = new Map<string, number>();
            for (const {step} of row.indexes.map(index => messages[index])) {
                if (step) times.set(step, (times.get(step) ?? 0) + 1);
            }
            row.label = [...times].map(([step, count]) => count > 1 ? `${step} (${count} times)` : step).join(' · ') || 'Given by ASP Chef';
        }
    }
    return rows;
}

/**
 * Where a text starts to repeat itself, if its end is the same piece again and again: some models do so until the longest
 * answer, above all when they think. Undefined if it does not.
 */
export function loop_start(text: string): number | undefined {
    const SEED = 30, TIMES = 5, LENGTH = 600;
    const seed = text.slice(-SEED);
    let found = text.length - SEED;
    for (let tries = 0; tries < 50; tries++) {
        found = found > 0 ? text.lastIndexOf(seed, found - 1) : -1;
        const period = text.length - SEED - found;
        const length = Math.max(TIMES * period, LENGTH);
        if (found === -1 || length > text.length) {
            return undefined;
        }
        if (text.slice(-length + period) === text.slice(-length, -period)) {
            let start = text.length - length;
            while (start > 0 && text[start - 1] === text[start - 1 + period]) {
                start--;
            }
            return start + period;      // once is not a repetition
        }
    }
    return undefined;
}

/**
 * Whether the thoughts come back to the same sentence many times, with other words in between ("Wait..."): the model has its
 * answer, and does not write it. Only for thoughts: an answer can have the same line in many places.
 */
export function goes_round(thoughts: string, times = 10): boolean {
    const seen = new Map<string, number>();
    return thoughts.split('\n').some(line => {
        const text = line.trim();
        seen.set(text, (seen.get(text) ?? 0) + 1);
        return text.length >= 25 && seen.get(text) >= times;
    }) || goes_on_the_same(thoughts) || is_ready(thoughts);
}

const ANNOUNCES = /^\W*(ready|done|proceeds?|all (good|set)|output (generation|matches)|final (check|answer|decision|polish)|(i will|i'll|let's|let me) (now )?(write|generate|formulate|provide|output|answer|respond|state|present|structure|produce|ensure|proceed)|(the|my) (response|answer|output) (is|will|should))\b/i;

/** It says many times that it is going to answer, as qwen3.6 does, and it goes on thinking. */
function is_ready(thoughts: string, times = 15): boolean {
    return thoughts.split('\n').filter(line => ANNOUNCES.test(line.trim())).length >= times;
}

/** "I will ensure the answer is right. I will ensure the answer is valid...": the last lines begin with the same words. */
function goes_on_the_same(thoughts: string, last = 20, words = 4): boolean {
    const lines = thoughts.split('\n').slice(0, -1).map(line => line.trim().split(/\s+/)).filter(line => line[0] !== '').slice(-last);
    const starts = new Map<string, number>();
    for (const line of lines) {
        const start = line.slice(0, words).join(' ');
        if (line.length > words && line.slice(0, words).every(word => /^[a-z']+$/i.test(word))) {        // sentences: not data or rules
            starts.set(start, (starts.get(start) ?? 0) + 1);
        }
    }
    return Math.max(0, ...starts.values()) >= last * 0.75;
}

/** The last thought that is complete, on one line. */
export function last_thought(thoughts: string): string {
    const lines = thoughts.split('\n').slice(0, -1).map(line => line.replace(/[*`#>]+/g, '').trim()).filter(line => /[a-z]{2}/i.test(line));
    return lines.at(-1)?.slice(0, 200) ?? '';
}

/** `loop_start` for a text that grows: it looks at it only now and then. `max_thoughts`: in characters. */
export function loop_watcher(every = 200, max_thoughts = Infinity) {
    let looked = 0;
    return (text: string, are_thoughts = false): number | undefined => {
        if (text.length - looked < every) {
            return undefined;
        }
        looked = text.length;
        return loop_start(text) ?? (are_thoughts && (text.length > max_thoughts || goes_round(text)) ? text.length : undefined);
    };
}
