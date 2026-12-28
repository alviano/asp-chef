<script module>
    import {Recipe} from "$lib/recipe";
    import {consts} from "$lib/consts";
    import {Utils} from "$lib/utils";

    // the logic of the operation is in Recipe.logic.ts
    import * as logic from "./Recipe.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {resolve} from "$app/paths";
    import {Button, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onMount} from "svelte";
    import Popover from "$lib/Popover.svelte";
    import RegisteredCode from "$lib/RegisteredCode.svelte";
    import LazyOperation from "$lib/LazyOperation.svelte";
    import Nop from "$lib/operations/Nop.svelte";
    import RecipeOperation from "$lib/operations/Recipe.svelte";
    import {ungroup} from "$lib/ungroup";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding,
        remote_name = undefined
    } = $props();

    let recipe_url = $state.raw('');
    let ingredients = $state.raw([]);
    let number_of_ingredients_to_implode = $state.raw(0);
    let doc = $state.raw('');
    let predicate_mapping = $state([]);

    function normalized_recipe_url(recipe_url) {
        try {
            return consts.DOMAIN + '#' + new URL(recipe_url).hash.slice(1);
        } catch {
            return '';
        }
    }

    function add_predicate_mapping() {
        predicate_mapping.push([]);
        predicate_mapping = predicate_mapping;
        edit();
    }

    function change_predicate_mapping(index, source, value) {
        predicate_mapping[index][source] = value;
        edit();
    }

    function remove_predicate_mapping(index) {
        predicate_mapping.splice(index, 1)
        predicate_mapping = predicate_mapping;
        edit();
    }

    function edit_recipe() {
        options.locked = false;
        edit();
    }

    function lock_recipe() {
        options.locked = true;
        edit();
    }

    function edit() {
        options.predicate_mapping = $state.snapshot(predicate_mapping);
        Recipe.edit_operation(id, index, options);
    }

    async function explode() {
        const stores = new Map();
        for (const [ingredient_index, ingredient] of ingredients.entries()) {
            const id = await Recipe.add_operation(ingredient.operation, ingredient.options, index + ingredient_index + 1);
            if (ingredient.operation === 'Store') {
                stores.set(ingredient.id, Recipe.id_of_ingredient(index + ingredient_index + 1));
            } else if (ingredient.operation === 'Restore') {
                const the_options = JSON.parse(JSON.stringify(ingredient.options));
                the_options.store = stores.get(ingredient.options.store) ?? ingredient.options.store;
                Recipe.edit_operation(id, index + ingredient_index + 1, the_options);
            }
        }
    }

    function implode(number) {
        options.url = `${consts.DOMAIN}${resolve('/')}#${Recipe.serialize_ingredients(index + 1, number)}`;
        edit();
        Recipe.remove_operations(index + 1, number);
    }

    async function copy_to_clipboard(url) {
        await navigator.clipboard.writeText(url);
        Utils.snackbar("URL ready to be pasted!", {color: 'success'});
    }

    async function resolve_url() {
        options.url = await Recipe.expand_if_short_link(recipe_url);
        edit();
    }

    function shorten_url() {
        Utils.confirm_short_link(options.url, "The recipe contains no sensitive information and I want to create a short URL for it?", async () => {
            try {
                options.url = await Recipe.shorten_link(options.url);
                edit();
            } catch (error) {
                Utils.snackbar(String(error), {color: 'error'});
            }
        });
    }

    function leave_only_side_output(options) {
        return {
            ...options,
            hide_header: true,
            readonly: true
        };
    }

    async function register(options) {
        try {
            await Recipe.new_remote_recipe_operation(options.name, options.url, options.predicate_mapping.map(([a, _]) => a), 'Undocumented recipe');
        } catch (error) {
            Utils.snackbar(`Not registered: ${error?.message ?? error}`, {color: 'error'});
            return;
        }
        Utils.snackbar("Registered! Search in the Operations panel to find the new operation", {color: 'success'});
    }

    onMount(() => {
        if (remote_name) {
            const remote = Recipe.get_remote_recipe_operation(remote_name);
            doc = remote.doc;
        }
        if (options) {
            predicate_mapping = options.predicate_mapping;
        }
    });

    // the logic sends the URL of the nested recipe and its ingredients
    $effect(() => Recipe.show_in_view(id, (the_recipe_url, the_ingredients) => {
        recipe_url = the_recipe_url;
        ingredients = the_ingredients;
    }));
</script>

<Operation {id} operation={remote_name || operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet description()}
        <div >
            {#if remote_name}
                {@html Utils.render_markdown(doc)}
            {/if}
        </div>
    {/snippet}
    {#if !options.locked}
        <InputGroup>
            <InputGroupText>Name</InputGroupText>
            <Input type="text"
                   bind:value={options.name}
                   placeholder="Recipe name (possibly to register it as an operation)"
                   oninput={edit}
                   data-testid="Recipe-name"
            />
            <Button size="sm" disabled={!options.name || !options.url} onclick={() => register(options)}>Register</Button>
        </InputGroup>
        <InputGroup>
            <Input type="text"
                   bind:value={options.url}
                   placeholder={consts.DOMAIN + '#/...%21'}
                   oninput={edit}
                   data-testid="Recipe-url"
            />
            {#if recipe_url === options.url}
                <Button size="sm" title="Shorten recipe URL (not suggested in case of sensitive information in the URL)" onclick={shorten_url}>
                    <Icon name="arrows-angle-contract" />
                </Button>
            {:else}
                <Button size="sm" title="Replace shorten recipe URL with its long version" onclick={resolve_url}>
                    <Icon name="arrows-angle-expand" />
                </Button>
            {/if}
            <Button size="sm" title="Copy to clipboard" onclick={() => copy_to_clipboard(normalized_recipe_url(recipe_url))}>
                <Icon name="clipboard-plus" />
            </Button>
            <Button href={normalized_recipe_url(recipe_url)} target="_blank">
                Open in new tab
            </Button>
        </InputGroup>
    {/if}
    <InputGroup>
        <Input type="text" aria-label="Section" value="Predicate mapping" disabled={true} />
        {#if options.locked}
            <Button onclick={edit_recipe}>
                Edit recipe
            </Button>
        {:else}
            <Button onclick={lock_recipe}>
                Lock recipe
            </Button>
            <Button onclick={add_predicate_mapping} title="Add new predicate mapping">
                <Icon name="cart-plus" />
            </Button>
        {/if}
    </InputGroup>
    <InputGroup>
        {#each predicate_mapping as [predicate, source], index (index)}
            <InputGroup>
                <InputGroupText></InputGroupText>
                <Input type="text"
                       value={predicate}
                       placeholder="A predicate used in the recipe"
                       oninput={(event) => change_predicate_mapping(index, 0, event.target.value)}
                       data-testid="predicate"
                       invalid={predicate && !Utils.is_valid_predicate(predicate)}
                       disabled={options.locked}
                />
                <InputGroupText>from</InputGroupText>
                <Input type="text"
                       value={source}
                       placeholder="A predicate in input (to be replaced with the predicate in the recipe)"
                       oninput={(event) => change_predicate_mapping(index, 1, event.target.value)}
                       data-testid="source"
                       invalid={source && !Utils.is_valid_predicate(source)}
                />
                {#if !options.locked}
                    <Button aria-label="Remove" onclick={(event) => { event.preventDefault(); remove_predicate_mapping(index); }}>
                        <Icon name="trash" />
                    </Button>
                {/if}
            </InputGroup>
        {/each}
    </InputGroup>
    {#if !options.locked}
        <InputGroup>
            <Button onclick={() => implode(number_of_ingredients_to_implode)}>
                Implode
            </Button>
            <Input type="number"
                   bind:value={number_of_ingredients_to_implode}
                   min="0"
                   title="Number of ingredients below to implode (0 for all)"
                   data-testid="Recipe-number-of-ingredients-to-implode"
            />
            <InputGroupText>
                ingredients, from #{index + 2} to #{number_of_ingredients_to_implode ? index + 1 + number_of_ingredients_to_implode : 'end'}
            </InputGroupText>
        </InputGroup>
        <InputGroup>
            <Button onclick={explode} title="Add its ingredients below it">Explode</Button>
            <Button onclick={() => ungroup(index)} title="Its ingredients take its place">Ungroup</Button>
            <InputGroupText>
                <Popover title="Ingredients in the Recipe">
                    {#snippet value()}
                                        <div >
                            {#each ingredients as ingredient, index (index)}
                                <span>
                                    #{index + 1}. {ingredient.operation}
                                    {#if !ingredient.options.apply}
                                        [not applied]
                                    {/if}
                                    {#if ingredient.options.stop}
                                        [STOP!]
                                    {/if}
                                </span><br />
                            {/each}
                        </div>
                                    {/snippet}
                    <code>{ingredients.length} ingredients</code>
                </Popover>
            </InputGroupText>
            <Input disabled={true} />
        </InputGroup>
    {/if}
    {#snippet output()}
        <div >
            {#key ingredients}
                {#each ingredients as item, item_index (item_index)}
                    {#if Recipe.is_remote_code_operation(item.operation)}
                        <RegisteredCode remote_name={item.operation} id={item.id} options={leave_only_side_output(item.options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.is_remote_recipe_operation(item.operation)}
                        <RecipeOperation remote_name={item.operation} id={item.id} options={leave_only_side_output(item.options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.has_operation_type(item.operation)}
                    <LazyOperation operation={item.operation} id={item.id} options={leave_only_side_output(item.options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else if Recipe.has_operation_type(`@deprecated/${item.operation}`)}
                    <LazyOperation operation={`@deprecated/${item.operation}`} id={item.id} options={leave_only_side_output(item.options)} {index} add_to_recipe={undefined} keybinding={undefined} />
                    {:else}
                        <Nop id={item.id} options={item.options} index={index} add_to_recipe={undefined} keybinding={undefined} />
                        <div class="alert-warning p-3" data-fix-ingredient-index={index}>
                            <h5 class="alert-heading">Oops!</h5>
                            Unknown operation replaced by Nop: {item.operation}.
                            Explode the recipe, fix it, and implode it back.
                        </div>
                    {/if}
                {/each}
            {/key}
        </div>
    {/snippet}
</Operation>
