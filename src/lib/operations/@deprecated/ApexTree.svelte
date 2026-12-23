<script module>
    // the logic of the operation is in ApexTree.logic.ts
    import * as logic from "./ApexTree.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import Operation from "$lib/Operation.svelte";
    import {InputGroupText} from "@sveltestrap/sveltestrap";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroupText>
        This operation is available only on local installations.
        Check the documentation for details.
    </InputGroupText>
</Operation>
