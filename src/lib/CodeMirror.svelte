<script>
    import CodeMirror from "svelte-codemirror-editor";
    import {asp as asp_language, code_colors} from "$lib/asp_language";
    import {consts} from "$lib/consts";
    import {error_marks, errors_in, mark_errors} from "$lib/error_marks.svelte";
    import {tick} from "svelte";

    // no default value: binding a missing option (as in old links) would be an error
    let {value = $bindable(), onready = undefined, label = undefined, asp = false, extensions = undefined, ...props} = $props();

    // asp: with the colors of ASP programs and models
    const all_extensions = $derived([error_marks, asp ? asp_language : code_colors, ...extensions ?? []]);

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

    // consts.TESTING can flip at runtime (see +OperationsList.svelte), so focus whatever is actually mounted
    export function focus() {
        (textarea ?? view)?.focus();
    }
</script>

{#if consts.TESTING}
    <!-- in tests, a plain textarea: like the editor, it reports changes (to save them in the recipe) -->
    <textarea class="w-100 vh-100" aria-label={name} bind:this={textarea} bind:value oninput={() => props.onchange?.(value)}></textarea>
{:else}
    <div class={['editor', {'editor-readonly': props.readonly}]} role="presentation" onfocusout={give_last_change}>
        <CodeMirror bind:value={() => shown_value, (text) => value = text} onready={handle_ready} extensions={all_extensions} {...props} />
    </div>
{/if}
