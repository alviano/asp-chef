// The errors and warnings shown on the ingredients. They stay until the recipe has run again, and those of an ingredient
// that the user is writing are only a line below it: otherwise its size would change at every pause.
import type {ClingoFailure} from "$lib/core/clingo_errors";
import {INTERCEPTOR} from "$lib/insertion";

export interface Shown {
    error: unknown;
    warnings: ClingoFailure[];
    /** Only in the line below the ingredient, until the user opens it. */
    quiet: boolean;
    /** Of the text before the last change. */
    old: boolean;
}

/** By id of the ingredient. */
export const shown_errors: Record<string, Shown | undefined> = $state({});

// ingredients whose editors were used
const written = new Set<string>();

export function is_written(id: string | undefined) {
    if (id !== undefined) {
        written.add(id);
    }
}

/** Update what is shown on ingredient `id`; `done`: there is nothing to wait for. */
export function show_errors(id: string, error: unknown, warnings: ClingoFailure[], done: boolean) {
    const shown = shown_errors[id];
    if (error || warnings.length > 0) {
        shown_errors[id] = {error, warnings, quiet: shown?.quiet ?? written.has(id), old: false};
    } else if (done) {
        delete shown_errors[id];
    } else if (shown && !shown.old) {
        shown.old = true;
    }
}

/** Is there a line below the ingredient at `index`, in the editor of recipes? */
export function has_gap(recipe: {operation: string, options: Record<string, any>}[], index: number): boolean {
    const item = recipe[index], next = recipe[index + 1];
    return !!item && item.operation !== INTERCEPTOR && (item.options.stop ||
        (next?.operation !== INTERCEPTOR && !(item.options.hide_header && next?.options.hide_header)));
}

/** One line: where the first error (or warning) is, and what it is. */
export function summary_of(error: unknown): string {
    const lines = String(error instanceof Error ? error.message : error).split('\n').map(line => line.trim()).filter(line => line !== '');
    const where = /^(.*\bline \d+)(?:, column \d+)?:$/i.exec(lines[0] ?? '')?.[1];
    const what = lines.find(line => /^(?:error|info): /.test(line))?.replace(/^\w+: /, '') ?? lines[where ? 1 : 0] ?? 'Error';
    return where ? `${where}: ${what}` : what;
}
