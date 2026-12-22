<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    const operation = "Set Timeout";
    export const default_extra_options = {
        seconds: Option(30, "The maximum time in seconds for a Clingo execution", "number"),
    };

    Recipe.register_operation_type(operation, async (input, options) => {
        Utils.clingo_timeout = options.seconds;
        return input;
    });
</script>

<script>
    import {Input} from "@sveltestrap/sveltestrap";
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
        <code class="float-end">
            {options.seconds} seconds
        </code>
    </div>
</Operation>
