<script module>
    // the logic of the operation is in Javascript.logic.ts
    import * as logic from "./Javascript.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;

    // colors and suggestions of the editor
    import {javascript} from "@codemirror/lang-javascript";

    const extensions = [javascript()];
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
                language="Javascript" testid="Javascript-code" {extensions}
                describe={(code) => Utils.describe_ingredient(code)} />
