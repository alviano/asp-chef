<script module>
    import {Option, Recipe} from "$lib/recipe";

    const operation = "Unique Consecutive";
    export const default_extra_options = {
        ignored_predicates: Option([], "List of predicates to ignore when checking for consecutive uniqueness", "predicate_name[]"),
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            listeners.get(id)(input);
        } catch (error) { /* component not mounted, possibly because of headless mode */ }

        const res = [];
        let previous_model = null;
        for (let index = 0; index < input.length; index++) {
            const part = input[index];
            const key = part.filter(atom => !options.ignored_predicates.includes(atom.predicate))
                .map(atom => atom.str).toString();
            if (previous_model !== key) {
                res.push(part);
            }
            previous_model = key;
        }
        return res;
    });
</script>

<script>
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Utils} from "$lib/utils";
    import {Input, InputGroup, Label} from "@sveltestrap/sveltestrap";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input_predicates = $state.raw([]);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function toggle_predicate(predicate) {
        const index_of_predicate = options.ignored_predicates.indexOf(predicate);
        if (index_of_predicate !== -1) {
            options.ignored_predicates.splice(index_of_predicate, 1);
        } else {
            options.ignored_predicates.push(predicate);
        }
        edit();
    }

    onMount(() => {
        listeners.set(id, (input) => {
            input_predicates = Utils.predicates(input);
        });
    });

    onDestroy(() => {
        listeners.delete(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div class="m-3">
        <Label>Excluded predicates</Label>
        {#each input_predicates as predicate}
            <div role="button" tabindex="0" onclick={() => toggle_predicate(predicate)} onkeydown={() => {}}>
                <InputGroup>
                    <Input type="switch" checked={options.ignored_predicates.includes(predicate)} />
                    <Label>{predicate}</Label>
                </InputGroup>
            </div>
        {/each}
    </div>
</Operation>
