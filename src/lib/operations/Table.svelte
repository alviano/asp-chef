<script module>
    // the logic of the operation is in Table.logic.ts
    import * as logic from "./Table.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, ButtonGroup, Icon, Input, InputGroup, InputGroupText, Table} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import Popover from "$lib/Popover.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let models = $state.raw([]);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function argument_indices(model) {
        const max = model.reduce((max, atom) => Math.max(max, atom.terms ? atom.terms.length : 0), 0);
        return [...Array(max).keys()];
    }

    function add_sort(sort_index = 0, descending = false) {
        Recipe.add_operation(
            'Sort by Predicate or Argument',
            { ...Recipe.common_default_options(), sort_index: sort_index, descending: descending },
            index
        );
    }

    function match(atom) {
        try {
            return atom.str.match(new RegExp(options.search, 'i'));
        } catch {
            return true;
        }
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            models = input;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>UI Elements</InputGroupText>
        <Button outline={options.hide_search} onclick={() => { options.hide_search = !options.hide_search; edit(); }}>Search</Button>
        <Button outline={options.hide_model_index} onclick={() => { options.hide_model_index = !options.hide_model_index; edit(); }}>Model Index</Button>
        <Button outline={options.hide_sort_buttons} onclick={() => { options.hide_sort_buttons = !options.hide_sort_buttons; edit(); }}>Sort Buttons</Button>
    </InputGroup>
    {#snippet output()}
        <div >
            {#if !options.hide_search}
                <InputGroup>
                    <InputGroupText>Search</InputGroupText>
                    <Input type="search" placeholder="Search..." bind:value={options.search} oninput={edit} data-testid="Table-search" />
                </InputGroup>
            {/if}
            <div class="m-1" style="overflow-y: auto;">
                {#each models as model, model_index (model_index)}
                    {#if !options.hide_model_index}
                        <h6 class="text-center">Model #{model_index + 1}</h6>
                    {/if}
                    <Table bordered data-testid="Table">
                        {#if !options.hide_sort_buttons}
                            <thead>
                                <tr>
                                    <th>
                                        <Popover block title="Sort by predicate" value="Add a Sort operation before this ingredient.">
                                            <ButtonGroup class="align-content-center">
                                            <InputGroupText>Predicate</InputGroupText>
                                                    <Button size="sm" onclick={() => add_sort(0, true)} aria-label="Sort by predicate, descending" data-testid="Table-sort-desc-0">
                                                        <Icon name="arrow-up" />
                                                    </Button>
                                                <Button size="sm" onclick={() => add_sort(0, false)} aria-label="Sort by predicate, ascending" data-testid="Table-sort-asc-0">
                                                    <Icon name="arrow-down" />
                                                </Button>
                                            </ButtonGroup>
                                        </Popover>
                                    </th>
                                    {#each argument_indices(model) as arg_index, item_index (item_index)}
                                        <th>
                                            <Popover block title="Sort by argument #{arg_index + 1}" value="Add a Sort operation before this ingredient.">
                                                <ButtonGroup class="align-content-center">
                                                    <InputGroupText>Arg#{arg_index + 1}</InputGroupText>
                                                    <Button size="sm" onclick={() => add_sort(arg_index + 1, true)} aria-label="Sort by argument {arg_index + 1}, descending" data-testid="Table-sort-desc-{arg_index + 1}">
                                                        <Icon name="arrow-up" />
                                                    </Button>
                                                    <Button size="sm" onclick={() => add_sort(arg_index + 1, false)} aria-label="Sort by argument {arg_index + 1}, ascending" data-testid="Table-sort-asc-{arg_index + 1}">
                                                        <Icon name="arrow-down" />
                                                    </Button>
                                                </ButtonGroup>
                                            </Popover>
                                        </th>
                                    {/each}
                                </tr>
                            </thead>
                        {/if}
                        <tbody>
                            {#if model.length === 0}
                                <tr>
                                    <td>EMPTY</td>
                                </tr>
                            {:else}
                                {#each model as atom, item_index (item_index)}
                                    {#if match(atom)}
                                        <tr>
                                            <td><code>{atom.predicate || 'CONSTANT'}</code></td>
                                            {#if atom.terms}
                                                {#each atom.terms as term, item_index (item_index)}
                                                    <td><code>{term.str}</code></td>
                                                {/each}
                                            {:else if atom.string !== undefined || atom.number !== undefined}
                                                <td><code>{atom.str}</code></td>
                                            {/if}
                                        </tr>
                                    {/if}
                                {/each}
                            {/if}
                        </tbody>
                    </Table>
                {/each}
            </div>
        </div>
    {/snippet}
</Operation>
