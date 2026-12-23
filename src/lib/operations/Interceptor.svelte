<script module>
    // the logic of the operation is in Interceptor.logic.ts
    import * as logic from "./Interceptor.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div class="alert-warning p-3" style="color: white">
        <h5 class="alert-heading">Attention!</h5>
        New ingredients intercepted here.
    </div>
</Operation>
