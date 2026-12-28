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
    import Options from "$lib/Options.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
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

    const pattern = $derived.by(() => {
        try {
            return new RegExp(options.search, 'i');
        } catch {
            return /(?:)/;      // it is being written: everything
        }
    });
    const found = $derived(models.map(model => model.filter(atom => pattern.test(atom.str))));

    // thousands of rows would slow the whole page down: they are added in steps, after the search in all of them
    const ROWS = 500;
    const TITLE = 5;        // the space of the title and of the first row of a model, in rows
    let room = $state(ROWS);
    const shown = $derived.by(() => {
        const res = [];
        for (let i = 0, left = room; i < models.length && left > 0; i++) {
            res.push(found[i].slice(0, left));
            left -= res[i].length + TITLE;
        }
        return res;
    });
    const count = (tables) => tables.reduce((sum, atoms) => sum + atoms.length, 0);
    const rows_left = $derived(count(found) - count(shown));
    const more = $derived(rows_left > 0 ? `${rows_left} more ${rows_left === 1 ? 'row' : 'rows'}` :
        shown.length < models.length ? `${models.length - shown.length} more ${models.length - shown.length === 1 ? 'model' : 'models'}` : '');

    // the tables are as tall as their rows, up to the height of the options (missing in older recipes): then they scroll
    const MIN_HEIGHT = 120;
    const usual_height = default_extra_options.height.default;
    let content = $state.raw();
    let can_resize = $state.raw(false);     // measured here: an observer that adds the grip changes what it observes

    $effect(() => {
        void [shown, options.hide_model_index, options.hide_sort_buttons];
        can_resize = !!content && content.scrollHeight > MIN_HEIGHT;
    });

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            models = input;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });

    const fields = [
        {key: 'hide_search', label: 'Search bar', help: "Above the table", inverted: true},
        {key: 'hide_model_index', label: 'Model numbers', help: "A title above the table of each model", inverted: true},
        {key: 'hide_sort_buttons', label: 'Sort buttons', help: "In the first row: they add an ingredient that sorts", inverted: true},
    ];
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    {#snippet output()}
        <div >
            {#if !options.hide_search}
                <InputGroup>
                    <InputGroupText>Search</InputGroupText>
                    <Input type="search" placeholder="Search..." bind:value={options.search} oninput={edit} data-testid="Table-search" />
                </InputGroup>
            {/if}
            <div class="m-1" style="max-height: {options.height || usual_height}px; overflow-y: auto;" bind:this={content} data-testid="Table-content">
                {#each shown as atoms, model_index (model_index)}
                    {const model = $derived(models[model_index] ?? [])}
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
                                {#each atoms as atom, item_index (item_index)}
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
                                {/each}
                            {/if}
                        </tbody>
                    </Table>
                {/each}
                {#if more}
                    <div class="text-center">
                        <Button size="sm" outline onclick={() => { room += 2 * ROWS; }} data-testid="Table-more">{more}</Button>
                    </div>
                {/if}
            </div>
            {#if can_resize}
                <HeightGrip bind:height={options.height} usual={usual_height} min={MIN_HEIGHT} onedit={edit} readonly={options.readonly} />
            {/if}
        </div>
    {/snippet}
</Operation>
