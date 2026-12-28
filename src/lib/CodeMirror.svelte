<script>
    import CodeMirror from "svelte-codemirror-editor";
    import {asp_completion} from "$lib/asp_completion";
    import {asp as asp_language, code_colors} from "$lib/asp_language";
    import {consts} from "$lib/consts";
    import {error_marks, errors_in, mark_errors} from "$lib/error_marks.svelte";
    import {currentCompletions} from "@codemirror/autocomplete";
    import {is_written} from "$lib/ingredient_errors.svelte";
    import {ingredient_around} from "$lib/selection.svelte";
    import {tick} from "svelte";

    // no default value: binding a missing option (as in old links) would be an error
    let {value = $bindable(), onready = undefined, label = undefined, asp = false, completion = undefined, extensions = undefined, ...props} = $props();

    // asp: with the colors of ASP programs and models, and suggestions; completion: a function that gives what is known of the
    // program (CompletionData)
    const suggestions = asp_completion(() => completion?.() ?? {});
    const all_extensions = $derived([error_marks, ...asp ? [asp_language, suggestions] : [code_colors], ...extensions ?? []]);

    // name for screen readers
    const name = $derived(label ?? props.placeholder?.split('\n')[0] ?? 'Editor');

    // svelte-codemirror-editor shows the value again at each update, also if it is the same: what is being typed (reported
    // after consts.EDITOR_DELAY) would be lost when the recipe changes elsewhere, as an ingredient Timer does
    const shown_value = $derived(value ?? '');

    let view = $state.raw(null);
    let textarea = $state();

    function handle_ready(editor_view) {
        view = editor_view;
        view.contentDOM.setAttribute('aria-label', name);
        onready?.(editor_view);
        show_missed_change(editor_view, value);
    }

    // the errors of clingo that are in this text; what is shown changes first, when the recipe is changed
    $effect(() => {
        if (view) {
            mark_errors(view, errors_in(value));
        }
    });

    // svelte-codemirror-editor ignores the first change of the value, if it comes while the editor is being mounted
    // (e.g., the input written by the tour): the editor would show the old text, and typing would restore it
    async function show_missed_change(editor_view, mounted_value) {
        await tick();
        if (value !== mounted_value) {
            editor_view.dispatch({changes: {from: 0, to: editor_view.state.doc.length, insert: value ?? ''}});
        }
    }

    // what was typed in the last consts.EDITOR_DELAY is given when the user leaves the editor: it is of this field, also for the undo
    async function give_last_change() {
        const text = view?.state.doc.toString();
        if (props.readonly || text === undefined || text === (value ?? '')) {
            return;
        }
        const state = view.state;
        value = text;
        props.onchange?.(text);
        await tick();
        if (view.state !== state && view.state.doc.eq(state.doc)) {
            view.setState(state);       // the text was shown again: its undo and its cursor would be lost
        }
    }

    // Esc leaves the editor (dumbo-svelte), but not if it closes the suggestions. To know it before they are closed: the editor
    // takes Esc also while it looks for suggestions, with nothing to close on the page.
    let closing_suggestions = false;

    function see_escape(event) {
        closing_suggestions = event.key === 'Escape' && !!view && currentCompletions(view.state).length > 0;
    }

    function keep_escape(event) {
        if (closing_suggestions) {
            event.stopPropagation();
        }
    }

    export function has_focus() {
        return textarea ? document.activeElement === textarea : view?.hasFocus ?? false;
    }

    // the numbers of the lines are of the editor: they do not take the focus from it
    function press(event) {
        if (event.target.closest('.cm-gutters')) {
            event.preventDefault();
            focus();
        }
    }

    let visited = false;     // before, there is no cursor for the user

    function handle_focus(event) {
        visited = true;
        is_written(ingredient_around(event.currentTarget));
    }

    /** Adds a line at the cursor, or at the end if the user has not been here, and goes to the next line. */
    export function insert_line(line) {
        const text = textarea ? textarea.value : view.state.doc.toString();
        const at = !visited ? text.length : textarea ? textarea.selectionEnd : view.state.selection.main.to;
        const new_line = at === 0 || text[at - 1] === '\n' ? '' : '\n';
        const insert = `${new_line}${line}${text[at] === '\n' ? '' : '\n'}`;
        const cursor = at + new_line.length + line.length + 1;
        if (textarea) {
            textarea.setRangeText(insert, at, at);
            textarea.setSelectionRange(cursor, cursor);
            textarea.dispatchEvent(new Event('input', {bubbles: true}));
        } else {
            view.dispatch({changes: {from: at, insert}, selection: {anchor: cursor}, scrollIntoView: true, userEvent: 'input'});
        }
        focus();
    }

    // consts.TESTING can flip at runtime (see +OperationsList.svelte), so focus whatever is actually mounted
    export function focus() {
        (textarea ?? view)?.focus();
    }
</script>

{#if consts.TESTING}
    <!-- in tests, a plain textarea: like the editor, it reports changes (to save them in the recipe) -->
    <textarea class="w-100 vh-100" aria-label={name} bind:this={textarea} bind:value onfocus={() => visited = true} oninput={() => props.onchange?.(value)}></textarea>
{:else}
    <div class={['editor', {'editor-readonly': props.readonly}]} role="presentation" onmousedown={press} onfocusin={handle_focus} onfocusout={give_last_change} onkeydowncapture={see_escape} onkeydown={keep_escape}>
        <CodeMirror bind:value={() => shown_value, (text) => value = text} onready={handle_ready} extensions={all_extensions} {...props} />
    </div>
{/if}
