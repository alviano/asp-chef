<script module>
    // the logic of the operation is in Python.logic.ts
    import * as logic from "./Python.logic";
    import {python_extensions} from "$lib/python_language";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Utils} from "$lib/utils";
    import CodeIngredient from "$lib/CodeIngredient.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();
</script>

<CodeIngredient {id} {operation} bind:options {index} {default_extra_options} {add_to_recipe} {keybinding}
                language="Python" testid="Python-code" extensions={python_extensions}
                describe={(code) => Utils.run_python(code, [], "DESCRIBE")} />
