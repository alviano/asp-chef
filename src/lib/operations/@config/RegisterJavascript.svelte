<script module>
    // the logic of the operation is in RegisterJavascript.logic.ts
    import * as logic from "./RegisterJavascript.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import RegisterCode from "$lib/RegisterCode.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();
</script>

<RegisterCode {id} {operation} bind:options {index} {default_extra_options} {add_to_recipe} {keybinding} language="Javascript" />
