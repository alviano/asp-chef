<script module>
    // the logic of the operation is in ExpandGlobalVariables.logic.ts
    import * as logic from "./ExpandGlobalVariables.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Dumbo} from "$lib/operations/@dumbo/dumbo";
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {AutoHideBadge} from "dumbo-svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
        rules = rules;
    }

    let rules = $state.raw([]);

    function is_expanded(rule, variable) {
        return options.expand[rule] && options.expand[rule][variable];
    }

    function toggle_expand(rule, variable) {
        if (!(rule in options.expand)) {
            options.expand[rule] = {};
        }
        options.expand[rule][variable] = !options.expand[rule][variable];
        edit();
    }

    function clear() {
        options.expand = {};
        edit();
    }

    onMount(() => {
        Recipe.show_in_view(id, async (program) => {
            const json = await Dumbo.fetch(Recipe.operation_context(index, id), "global-safe-variables/", {
                program
            });
            rules = json.rules;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 8em;">Program</InputGroupText>
        <Input type="text"
               bind:value={options.program_predicate}
               placeholder="program predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Herbrand base</InputGroupText>
        <Input type="text"
               bind:value={options.herbrand_base_predicate}
               placeholder="herbrand base predicate (optional)"
               oninput={edit}
        />
    </InputGroup>
    <Button block onclick={clear}>Clear expanded variables</Button>
    {#snippet output()}
        <div >
            {#each rules as {rule, variables}, rule_index (rule_index)}
                {#if variables.length > 0}
                    <InputGroup>
                        <InputGroupText style="width: 6em;"><strong>Rule #{rule_index + 1}</strong></InputGroupText>
                        <Input disabled />
                        {#each variables as variable, item_index (item_index)}
                            <Button outline={!is_expanded(rule, variable)}
                                    title="Expand"
                                    style="font-family: monospace; text-transform: none;"
                                    onclick={() => toggle_expand(rule, variable)}>
                                {variable}
                            </Button>
                        {/each}
                    </InputGroup>
                    <div style="height: {options.height}px; overflow-y: auto">
                        <AutoHideBadge color="warning">readonly</AutoHideBadge>
                        <CodeMirror asp value={rule} readonly lineWrapping={true} />
                    </div>
                {/if}
            {/each}
        </div>
    {/snippet}
</Operation>
