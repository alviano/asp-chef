<script module>
    // the logic of the operation is in Python.logic.ts
    import * as logic from "./Python.logic";
    import {python} from "@codemirror/lang-python";
    import {indentUnit} from "@codemirror/language";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const extensions = [python(), indentUnit.of("    ")];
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
                language="Python" testid="Python-code" {extensions}
                describe={(code) => Utils.run_python(code, [], "DESCRIBE")} />
