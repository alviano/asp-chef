<script>
    import CodeMirror from "svelte-codemirror-editor";
    import {consts} from "$lib/consts";

    let {value = $bindable(''), onready = undefined, ...props} = $props();

    let view = null;
    let textarea = $state();

    function handle_ready(editor_view) {
        view = editor_view;
        onready?.(editor_view);
    }

    // consts.TESTING can flip at runtime (see +OperationsList.svelte), so focus whatever is actually mounted
    export function focus() {
        (textarea ?? view)?.focus();
    }
</script>

{#if consts.TESTING}
    <!-- in tests, a plain textarea: like the editor, it reports changes (to save them in the recipe) -->
    <textarea class="w-100 vh-100" bind:this={textarea} bind:value oninput={() => props.onchange?.(value)}></textarea>
{:else}
    <CodeMirror bind:value onready={handle_ready} {...props} />
{/if}
