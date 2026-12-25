// The parts of an atom, to color them.
export type TokenKind = 'name' | 'number' | 'string' | 'constant' | 'plain';
export interface Token {
    kind: TokenKind;
    text: string;
}

const PARTS = /("(?:[^"\\]|\\.)*"?)|(\d+)|([_']*[a-z][\w']*)(\()?|([^"\d_'a-z]+|.)/gs;

/** `name` is a predicate or a function, `constant` a name with no arguments inside an atom. */
export function tokens_of(text: string): Token[] {
    const res: Token[] = [];
    let depth = 0;
    const plain = (text: string) => {
        if (res.at(-1)?.kind === 'plain') {
            res.at(-1).text += text;
        } else {
            res.push({kind: 'plain', text});
        }
    };
    for (const [part, string, number, name, open, other] of text.matchAll(PARTS)) {
        if (string !== undefined) {
            res.push({kind: 'string', text: part});
        } else if (number !== undefined) {
            res.push({kind: 'number', text: part});
        } else if (name !== undefined) {
            res.push({kind: open || depth === 0 ? 'name' : 'constant', text: name});
            if (open) {
                depth++;
                plain(open);
            }
        } else {
            depth += [...other].reduce((sum, char) => sum + (char === '(' ? 1 : char === ')' ? -1 : 0), 0);
            plain(other);
        }
    }
    return res;
}
