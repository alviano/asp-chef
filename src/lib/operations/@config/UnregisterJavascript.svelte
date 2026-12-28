<script module>
    // the logic of the operation is in UnregisterJavascript.logic.ts
    import * as logic from "./UnregisterJavascript.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import UnregisterCode from "$lib/UnregisterCode.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();
</script>

<UnregisterCode {id} {operation} bind:options {index} {default_extra_options} {add_to_recipe} {keybinding} language="Javascript" />
