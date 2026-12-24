<script>
    import CodeMirror from "svelte-codemirror-editor";
    import {consts} from "$lib/consts";

    // no default value: binding a missing option (as in old links) would be an error
    let {value = $bindable(), onready = undefined, label = undefined, ...props} = $props();

    // name for screen readers
    const name = $derived(label ?? props.placeholder?.split('\n')[0] ?? 'Editor');

    let view = null;
    let textarea = $state();

    function handle_ready(editor_view) {
        view = editor_view;
        view.contentDOM.setAttribute('aria-label', name);
        onready?.(editor_view);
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
    <CodeMirror bind:value={() => value ?? '', (text) => value = text} onready={handle_ready} {...props} />
{/if}
