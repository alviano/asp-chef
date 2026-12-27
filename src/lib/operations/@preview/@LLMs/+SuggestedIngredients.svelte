<script lang="ts">
    // Ingredients suggested by an assistant: what they are, and a button to add them to the recipe.
    import {Button, Icon} from "$lib/ui";
    import {Recipe} from "$lib/recipe";
    import {recipe} from "$lib/stores";
    import {place_of, read_suggestions, type Suggestions} from "./suggested_ingredients";

    interface Props {
        code: string;               // YAML
        assistant: string;          // its id: they are added above it
        seen: string[];             // the ids of the ingredients when the answer was written
        added?: string[];           // the ids of those that the user added
        disabled?: boolean;
        main?: boolean;             // the last one of the answer: those before it are often drafts
        onadd: (ids: string[]) => void;
        onask: (question: string) => void;
    }

    let {code, assistant, seen, added = [], disabled = false, main = true, onadd, onask}: Props = $props();

    let read = $state.raw<Suggestions>();
    $effect(() => {
        let current = true;
        read_suggestions(code, {
            operations: Recipe.operations(''),
            defaults: operation => Recipe.operation_default_options(operation),
            common: [...Object.keys(Recipe.common_default_options()), 'height'],
        }).then(found => { if (current) read = found; });
        return () => { current = false; };
    });

    const problems = $derived(read ? [read.problem, ...read.ingredients.map(({problem}) => problem)].filter(problem => problem !== undefined) : []);
    const ids = $derived($recipe.map(({id}) => id));
    const above = $derived($recipe.slice(0, Math.max(ids.indexOf(assistant), 0)));
    let chosen = $state.raw<string>();      // by the user: the id of the ingredient before them, '' for the start
    const at = $derived(chosen === '' ? 0 : ids.includes(chosen) ? ids.indexOf(chosen) + 1 : place_of(read?.after, seen, ids, assistant));
    // removed, or undone: they can be added again
    const there = $derived(added.map(id => ids.indexOf(id)).filter(index => index !== -1));

    async function add() {
        const place = at;
        const previous = $recipe[place - 1]?.id;
        const new_ids: string[] = [];
        for (const {operation, options} of read.ingredients) {
            new_ids.push(await Recipe.add_operation(operation, {...Recipe.operation_default_options(operation), ...options}, place + new_ids.length));
        }
        if (previous !== undefined) {
            Recipe.move_stop(previous, new_ids.at(-1));     // the recipe stops below what is added, as in IngredientGap.svelte
        }
        onadd(new_ids);
    }

    const text_of = (value: unknown) => typeof value === 'string' ? value : JSON.stringify(value);
</script>

<div class="chat-recipe" data-testid="SuggestedIngredients">
    {#if read}
        {#each read.ingredients as {operation, options, problem, warning}, index (index)}
            <div class="chat-recipe-item">
                <div class="chat-recipe-name">{operation}</div>
                {#each Object.entries(options) as [name, value] (name)}
                    {const text = $derived(text_of(value))}
                    {#if text.includes('\n') || text.length > 60}
                        <div class="chat-recipe-option">{name}</div>
                        <pre>{text}</pre>
                    {:else}
                        <div class="chat-recipe-option">{name}: <code>{text === '' ? '(empty)' : text}</code></div>
                    {/if}
                {/each}
                {#if warning && !problem}
                    <div class="chat-recipe-warning"><Icon name="exclamation-triangle" aria-hidden="true" /> {warning}</div>
                {/if}
            </div>
        {/each}
        {#if problems.length > 0}
            <div class="alert alert-warning small" role="alert">
                {read.problem ? '' : 'It cannot be added: '}{problems.join('; ')}.
                <Button size="sm" class="mt-2 d-block" {disabled}
                        onclick={() => onask(`The ingredients cannot be added to the recipe: ${problems.join('; ')}. Write the block again without this mistake.`)}>
                    Ask to correct it
                </Button>
            </div>
        {:else}
            <div class="chat-recipe-add">
                {#if there.length > 0}
                    <Icon name="check-lg" aria-hidden="true" /> Added as {there.map(index => `#${index + 1}`).join(', ')}
                {:else}
                    <Button color={main ? 'primary' : 'secondary'} outline={main ? undefined : true} size="sm" onclick={add} {disabled}><Icon name="plus-lg" aria-hidden="true" /> Add to recipe</Button>
                    <select class="select" aria-label="Place in the recipe" {disabled} bind:value={() => at === 0 ? '' : ids[at - 1], id => { chosen = id; }}>
                        <option value="">at the start</option>
                        {#each above as {id, operation}, index (id)}
                            <option value={id}>after #{index + 1}. {operation}</option>
                        {/each}
                    </select>
                {/if}
            </div>
        {/if}
    {/if}
</div>
