<script lang="ts">
    // Changes to the recipe suggested by an assistant: what they are, and a button to accept them.
    import {Button, Icon} from "$lib/ui";
    import {include_contents} from "$lib/history.svelte";
    import {interceptor_index} from "$lib/insertion";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {COMMON_OPTIONS, errors_of, suggestions_in} from "./assistant_context";
    import {changed_lines, content_of, place_of, type Accepted, type SeenRecipe, type Suggestion, type Suggestions} from "./suggested_ingredients";

    interface Props {
        code: string;               // YAML
        assistant: string;          // its id: new ingredients are added above it
        seen: SeenRecipe;           // the recipe when the answer was written
        accepted?: Accepted;        // if the user accepted it
        disabled?: boolean;
        main?: boolean;             // the last one of the answer: those before it are often drafts
        onaccepting?: () => void;   // the recipe is going to change
        onaccept: (accepted: Accepted) => void;
        onask: (question: string) => void;
    }

    let {code, assistant, seen, accepted, disabled = false, main = true, onaccepting, onaccept, onask}: Props = $props();

    const common = COMMON_OPTIONS();

    let read = $state.raw<Suggestions>();
    $effect(() => {
        let current = true;
        suggestions_in(code, seen).then(found => { if (current) read = found; });
        return () => { current = false; };
    });

    const problems = $derived(read ? [read.problem, ...read.ingredients.map(({problem}) => problem)].filter(problem => problem !== undefined) : []);
    const items = $derived(read?.ingredients ?? []);
    const additions = $derived(items.filter(({kind}) => kind === 'add'));
    const targets = $derived(items.filter(({kind}) => kind !== 'add'));

    const ids = $derived($recipe.map(({id}) => id));
    const seen_ids = $derived(seen.ingredients.map(({id}) => id));
    const was = (item: Suggestion) => seen.ingredients[item.target - 1];
    /** Its number now: the recipe can have changed. */
    const number_of = (item: Suggestion) => ids.indexOf(was(item)?.id) + 1;
    const content_at = (id: string) => {
        const ingredient = $recipe[ids.indexOf(id)];
        return ingredient && content_of(ingredient, common);
    };
    /** What happened to it after the answer. */
    const news_of = (item: Suggestion) => {
        const now = $recipe[number_of(item) - 1];
        return was(item) === undefined ? undefined : now === undefined ? 'removed' :
            content_of(now, common) === content_of(was(item), common) ? undefined : 'edited';
    };

    // the user can choose the place, if there is only one
    const one_place = $derived(additions.length > 0 && additions.slice(1).every(({after}) => after === undefined));
    const above = $derived($recipe.slice(0, Math.max(ids.indexOf(assistant), 0)));
    let chosen = $state.raw<string>();      // the id of the ingredient before them, '' for the start
    const interceptor = $derived($recipe[interceptor_index($recipe)]?.id);
    const place = (after: number | undefined) => place_of(after, seen_ids, ids, assistant, interceptor);
    const at = $derived(chosen === '' ? 0 : ids.includes(chosen) ? ids.indexOf(chosen) + 1 : place(additions[0]?.after));

    // undone, if all is as before: it can be accepted again
    const added = $derived((accepted?.added ?? []).map(id => ids.indexOf(id)).filter(index => index !== -1));
    const done = $derived(accepted !== undefined && (added.length > 0 || Object.entries(accepted.became).some(([id, content]) => content_at(id) === content)));
    const late = $derived(done ? [] : targets.filter(item => news_of(item) !== undefined));

    const button = $derived.by(() => {
        if (targets.length === 0) return 'Add to recipe';
        const [{kind}] = items;
        return items.length > 1 ? 'Apply these changes' : `${{change: 'Change', replace: 'Replace', remove: 'Remove', add: ''}[kind]} #${number_of(items[0])}`;
    });

    // what the last run says of them, and of those below; again when their output changes
    const first_touched = $derived(done ? Math.min(...added, ...targets.map(item => number_of(item) - 1).filter(index => index >= 0)) : Infinity);
    const errors = $derived(main && ui.outputs && first_touched !== Infinity && ui.outputs.slice(first_touched) ? errors_of($recipe.slice(0, ids.indexOf(assistant)), first_touched) : []);

    const summary = $derived([
        ...(added.length > 0 ? [`Added as ${added.map(index => `#${index + 1}`).join(', ')}`] : []),
        ...targets.map(item => item.kind === 'remove' ? `Removed ${item.operation}` : news_of(item) === 'removed' ? `${item.operation} was removed` :
            `${item.kind === 'replace' ? 'Replaced' : 'Changed'} #${number_of(item)}`),
    ].join(' · '));

    async function accept() {
        onaccepting?.();
        const new_ids: string[] = [];
        for (const {operation, options, after} of additions) {
            const now = $recipe.map(({id}) => id);
            const index = new_ids.length === 0 ? at : after === undefined ? now.indexOf(new_ids.at(-1)) + 1 : place_of(after, seen_ids, now, assistant, interceptor);
            new_ids.push(await Recipe.add_operation(operation, {...Recipe.operation_default_options(operation), ...options}, index));
            if (index > 0) {
                Recipe.move_stop(now[index - 1], new_ids.at(-1));     // the recipe stops below what is added, as in IngredientGap.svelte
            }
        }
        for (const item of targets) {
            const index = number_of(item) - 1;
            const {id, options} = $recipe[index];
            if (item.kind === 'change') {
                Recipe.edit_operation(id, index, {...options, ...item.options});
            } else if (item.kind === 'replace') {
                Recipe.replace_operation(index, item.operation, {...Recipe.operation_default_options(item.operation), ...item.options});
            } else {
                Recipe.remove_operation(index);
            }
            include_contents();     // undone together, also what is written in the ingredients
        }
        onaccept({added: new_ids, became: Object.fromEntries(targets.map(item => [was(item).id, content_at(was(item).id)]))});
    }

    const text_of = (value: unknown) => value === '' ? '(empty)' : typeof value === 'string' ? value : JSON.stringify(value) ?? '(none)';
    const is_long = (text: string) => text.includes('\n') || text.length > 60;
    const ICONS = {add: 'plus-lg', change: 'pencil', replace: 'arrow-repeat', remove: 'trash'};
</script>

<div class="chat-recipe" data-testid="SuggestedIngredients">
    {#if read}
        {#each items as item, index (index)}
            {const old_one = $derived(item.kind === 'add' ? undefined : was(item))}
            <div class="chat-recipe-item">
                <div class="chat-recipe-name">
                    <Icon name={ICONS[item.kind]} aria-hidden="true" />
                    {#if item.kind === 'add'}
                        {targets.length > 0 ? 'Add ' : ''}{item.operation}
                        {#if !one_place && (index === 0 || item.after !== undefined)}
                            <span class="chat-recipe-place">{place(item.after) === 0 ? 'at the start' : `after #${place(item.after)}`}</span>
                        {/if}
                    {:else}
                        {{change: 'Change', replace: 'Replace', remove: 'Remove'}[item.kind]}
                        #{number_of(item) || item.target}. {old_one?.operation ?? item.operation}{item.kind === 'replace' ? ` with ${item.operation}` : ''}
                    {/if}
                </div>
                {#each Object.entries(item.options) as [name, value] (name)}
                    {const text = $derived(text_of(value))}
                    {const old_text = $derived(item.kind === 'change' ? text_of(old_one.options[name]) : undefined)}
                    {#if old_text !== undefined && (is_long(text) || is_long(old_text))}
                        <div class="chat-recipe-option">{name}</div>
                        <pre class="chat-recipe-changes">{#each changed_lines(old_text, text) as line, i (i)}<span class="line-{line.kind}">{line.kind === 'gap' ? '...' : `${{same: ' ', old: '-', new: '+'}[line.kind]} ${line.text}`}
</span>{/each}</pre>
                    {:else if is_long(text)}
                        <div class="chat-recipe-option">{name}</div>
                        <pre>{text}</pre>
                    {:else}
                        <div class="chat-recipe-option">{name}: {#if old_text !== undefined}<code>{old_text}</code> → {/if}<code>{text}</code></div>
                    {/if}
                {/each}
                {#if item.doubt && !item.problem}
                    <div class="chat-recipe-warning"><Icon name="exclamation-triangle" aria-hidden="true" /> {item.doubt}.</div>
                {/if}
                {#if item.warning && !item.problem}
                    <div class="chat-recipe-warning"><Icon name="exclamation-triangle" aria-hidden="true" /> {item.warning}</div>
                {/if}
            </div>
        {/each}
        {#if problems.length > 0}
            <div class="alert alert-warning small" role="alert">
                {read.problem ? '' : 'It cannot be done: '}{problems.join('; ')}.
                <Button size="sm" class="mt-2 d-block" {disabled}
                        onclick={() => onask(`These changes to the recipe cannot be done: ${problems.join('; ')}. Write the block again without this mistake.`)}>
                    Ask to correct it
                </Button>
            </div>
        {:else}
            <div class="chat-recipe-add">
                {#if done}
                    <Icon name="check-lg" aria-hidden="true" /> {summary}
                {:else if late.length > 0}
                    <Icon name="exclamation-triangle" aria-hidden="true" />
                    {late.map(item => news_of(item) === 'removed' ? `${was(item).operation} is no longer in the recipe` : `#${number_of(item)} was edited after this answer`).join('; ')}: ask again.
                {:else}
                    <Button color={main ? 'primary' : 'secondary'} outline={main ? undefined : true} size="sm" onclick={accept} {disabled}>
                        <Icon name={items.length === 1 ? ICONS[items[0].kind] : targets.length === 0 ? 'plus-lg' : 'check-lg'} aria-hidden="true" /> {button}
                    </Button>
                    {#if one_place}
                        <select class="select" aria-label="Place in the recipe" {disabled} bind:value={() => at === 0 ? '' : ids[at - 1], id => { chosen = id; }}>
                            <option value="">at the start</option>
                            {#each above as {id, operation}, index (id)}
                                <option value={id}>after #{index + 1}. {operation}</option>
                            {/each}
                        </select>
                    {/if}
                {/if}
            </div>
            {#if errors.length > 0}
                <div class="alert alert-warning small" role="alert">
                    <span class="chat-recipe-error">{errors.join('\n')}</span>
                    <Button size="sm" class="mt-2 d-block" {disabled}
                            onclick={() => onask(`The recipe has a problem after these changes: ${errors.map(error => error.split('\n')[0]).join('; ')}. Correct it.`)}>
                        Ask to correct it
                    </Button>
                </div>
            {/if}
        {/if}
    {/if}
</div>
