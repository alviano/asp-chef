<script module>
    // the logic of the operation is in SetTimeout.logic.ts
    import * as logic from "./SetTimeout.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Input} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let seconds = $state.raw(options ? options.seconds % 60 : 5);
    let minutes = $state.raw(options ? Math.floor((options.seconds % 3600) / 60) : 0);
    let hours = $state.raw(options ? Math.floor(options.seconds / 3600) : 0);

    function edit() {
        options.seconds = seconds + 60 * minutes + 3600 * hours;
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div class="m-3">
        <Input type="range"
               min={0}
               max={59}
               bind:value={seconds}
               onchange={edit}
               title="Seconds"
               />
        <Input type="range"
               min={0}
               max={59}
               bind:value={minutes}
               onchange={edit}
               title="Minutes"
               />
        <Input type="range"
               min={0}
               max={23}
               bind:value={hours}
               onchange={edit}
               title="Hours"
               />
        <code class="float-start">
            {hours} hours, {minutes} minutes and {seconds % 60} seconds
        </code>
        <code class="float-end" style="pointer-events: none;">
            {options.seconds} seconds
        </code>
    </div>
</Operation>
