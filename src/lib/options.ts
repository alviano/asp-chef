// The list of options of an ingredient (Options.svelte): how each option is shown, and which ones were changed.
import type {DefaultExtraOption, DefaultExtraOptions} from "$lib/core/operation";

export interface Field {
    key: string;                // the option
    label: string;
    help?: string;              // default: the description of the option
    main?: boolean;             // always visible, not only in the open list
    wide?: boolean;             // a long value: it takes the place of the explanation
    min?: number;
    max?: number;
    step?: number;
    choices?: string[][];       // value and text of each one
    unavailable?: string[];     // the choices that cannot be selected
    placeholder?: string;
    inverted?: boolean;         // the option hides what the label names
    disabled?: boolean;
    testid?: string;
    onset?: (value: unknown) => void;       // the user turned it on or off, or wrote it (a change of the recipe does not call it)
}

/** The value shown for an option: old links may miss it. */
export function shown_value(field: Field, options: Record<string, any>, defaults: DefaultExtraOptions) {
    const value = options[field.key] ?? default_of(field, defaults);
    return field.inverted ? !value : value;
}

export function default_of(field: Field, defaults: DefaultExtraOptions): any {
    return (defaults[field.key] as DefaultExtraOption | undefined)?.default;
}

export function is_switch(field: Field, defaults: DefaultExtraOptions): boolean {
    return typeof default_of(field, defaults) === 'boolean';
}

export function help_of(field: Field, defaults: DefaultExtraOptions): string {
    return field.help ?? (defaults[field.key] as DefaultExtraOption | undefined)?.description ?? '';
}

export function is_changed(field: Field, options: Record<string, any>, defaults: DefaultExtraOptions): boolean {
    const value = options[field.key];
    // a number may be stored as text (e.g., the limits of a slider)
    return value !== undefined && `${value}` !== `${default_of(field, defaults)}`;
}

/** A changed option in a few words, for the folded list: "Best models to find: 3", "Keep encoded content", "No search bar". */
export function summary_of(field: Field, options: Record<string, any>, defaults: DefaultExtraOptions): string {
    const value = shown_value(field, options, defaults);
    if (is_switch(field, defaults)) {
        return value ? field.label : `No ${field.label[0].toLowerCase()}${field.label.slice(1)}`;
    }
    const text = value === '' || value === null ? 'empty' : `${value}`;
    return `${field.label}: ${text.length > 30 ? `${text.slice(0, 29)}…` : text}`;
}
