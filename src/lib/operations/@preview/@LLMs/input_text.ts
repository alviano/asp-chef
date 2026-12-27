// The input of the recipe, as given to a model.
import { Base64 } from "js-base64";

const ENCODED = /__base64__\("([A-Za-z0-9+/=\s]+)"\)/g;
const MAX_DECODED = 6000;       // characters

/** The input with its encoded texts decoded: a model decodes them by hand, slowly and with mistakes. */
export function readable_input(input: string): string {
    const texts: string[] = [];
    const text = input.replace(ENCODED, (atom, code) => {
        const decoded = Base64.isValid(code) ? Base64.decode(code) : '\uFFFD';
        if (/[\uFFFD\0]/.test(decoded)) {        // not a text
            return atom;
        }
        texts.push(decoded.length > MAX_DECODED ? `${decoded.slice(0, MAX_DECODED)}\n[... ${decoded.length - MAX_DECODED} more characters]` : decoded);
        return `__base64__("<the text ${texts.length} below, encoded>")`;
    });
    return [text, ...texts.map((decoded, i) => `Text ${i + 1}, decoded:\n${decoded}`)].join('\n\n');
}

/** The answer to a model that asks for these lines. */
export function input_lines(input: string, start: number, end: number): string {
    if (input.trim() === '') {
        return 'The input is empty.';
    }
    const lines = input.split('\n');
    if (start > lines.length) {
        return `The input has only ${lines.length} lines.`;
    }
    const last = Math.min(end, lines.length);
    return `Input lines ${start} to ${last}${start === 1 && last === lines.length ? ' (the whole input)' : ` of ${lines.length}`}:\n\n${readable_input(lines.slice(start - 1, last).join('\n'))}`;
}

/** Whether the lines are in the chat, as they are now. */
export function has_read_input(input: string, contents: string[]): boolean {
    return contents.some(content => content.startsWith('SYSTEM:') && [...content.matchAll(/^(?:SYSTEM: )?Input lines (\d+) to (\d+)/gm)]
        .some(([, start, end]) => content.includes(input_lines(input, Number(start), Number(end)))));
}
