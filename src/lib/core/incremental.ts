// Programs that clingo solves step by step, as #include <incmode> does: base and check(0), then step(1) and check(1), and so on
// up to the first step with a model.
import { only_code } from '$lib/core/theories';

export interface Incremental {
    /** To add at the end of the program, so that its lines are the same. */
    include: string;
    options: string[];
}

/**
 * What clingo needs to solve the program step by step, or undefined. As in dumbo-asp, a program with the parts step(t) and
 * check(t) does not have to include incmode: otherwise clingo ignores these parts, and those of the templates cannot be seen.
 * `#const imax = 20.` is the number of steps, as in clingo 5: clingo 6 has only an option.
 */
export function incremental(program: string, templates = ''): Incremental | undefined {
    if (!/#program\b|<\s*incmode\s*>/.test(program) && !templates.includes('#program step(')) {
        return undefined;       // most programs: large ones are not read twice
    }
    const code = only_code(`${program}\n${templates}`);
    const is_included = /#include\s*<\s*incmode\s*>/.test(code);
    const has_parts = /#program\s+step\s*\(/.test(code) && /#program\s+check\s*\(/.test(code);
    if (!is_included && !has_parts) {
        return undefined;
    }
    return {
        include: is_included ? '' : '\n#include <incmode>.',
        options: ['imin', 'imax'].flatMap((name) => {
            const value = new RegExp(`#const\\s+${name}\\s*=\\s*(\\d+)\\s*\\.`).exec(code)?.[1];
            return value === undefined ? [] : [`--${name}=${value}`];
        }),
    };
}
