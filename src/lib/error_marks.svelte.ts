// The errors of clingo in the editors: marks in the text, and going there.
import {type EditorState, type Range, StateEffect, StateField} from "@codemirror/state";
import {Decoration, type DecorationSet, EditorView} from "@codemirror/view";
import {ClingoFailure, type ErrorPlace} from "$lib/core/clingo_errors";
import {show_part} from "$lib/phone.svelte";
import {ui} from "$lib/state.svelte";

interface Mark extends ErrorPlace { message: string }

const set_marks = StateEffect.define<Mark[]>();

/** The range of the text; columns are characters, and emoji are two for the editor. */
function range_of(state: EditorState, {line, column, end_column}: ErrorPlace) {
    const {from, text} = state.doc.line(Math.min(line, state.doc.lines));
    const offset = (position: number) => [...text].slice(0, Math.max(0, position - 1)).join('').length;
    return {line: from, from: from + offset(column), to: from + offset(end_column)};
}

/** Editor extension: lines with errors, until the text changes. */
export const error_marks = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(marks, transaction) {
        if (transaction.docChanged) {
            marks = Decoration.none;
        }
        for (const effect of transaction.effects) {
            if (effect.is(set_marks)) {
                const ranges: Range<Decoration>[] = effect.value.flatMap((mark) => {
                    const {line, from, to} = range_of(transaction.state, mark);
                    const attributes = {title: mark.message};
                    return [Decoration.line({class: 'error-line', attributes}).range(line),
                        ...(to > from ? [Decoration.mark({class: 'error-mark', attributes}).range(from, to)] : [])];
                });
                marks = Decoration.set(ranges, true);
            }
        }
        return marks;
    },
    provide: field => EditorView.decorations.from(field),
});

/** The errors in an editor with this text. */
export function errors_in(text: string): Mark[] {
    return [...ui.errors_at_index as unknown[], ui.input_error].flatMap(error => error instanceof ClingoFailure ?
        error.places.filter(place => place.text === text).map(place => ({...place, message: error.message})) : []);
}

export function mark_errors(view: EditorView, marks: Mark[]) {
    // the text of the editor can still be the one before the change
    const shown = marks.filter(mark => mark.text === view.state.doc.toString());
    if (shown.length > 0 || view.state.field(error_marks, false)?.size) {
        view.dispatch({effects: set_marks.of(shown)});
    }
}

export async function show_ingredient(index: number) {
    await show_part('recipe');
    document.getElementById('recipe_ingredients')?.children[index]?.scrollIntoView({behavior: 'smooth', block: 'start'});
}

/** Go to the error: select it in the editor, or show at least the ingredient. */
export async function show_error(place: ErrorPlace) {
    await show_part(place.index === undefined ? 'input' : 'recipe');
    const parent = place.index === undefined ? document.querySelector('[data-panel="input"]') :
        document.getElementById('recipe_ingredients')?.children[place.index];
    for (const element of parent?.querySelectorAll<HTMLElement>('.cm-editor') ?? []) {
        const view = EditorView.findFromDOM(element);
        if (view?.state.doc.toString() === place.text) {
            const {from, to} = range_of(view.state, place);
            element.scrollIntoView({behavior: 'smooth', block: 'nearest'});
            view.focus();
            view.dispatch({selection: {anchor: from, head: to}, effects: EditorView.scrollIntoView(from, {y: 'center'})});
            return;
        }
    }
    parent?.scrollIntoView({behavior: 'smooth', block: 'start'});
}
