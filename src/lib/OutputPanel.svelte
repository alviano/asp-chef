<script>
    import ModelsView from "$lib/ModelsView.svelte";
    import {Button, Card, CardBody, CardHeader, CardTitle} from "$lib/ui";
    import {show_ingredient} from "$lib/error_marks.svelte";
    import ErrorPlaces from "$lib/ErrorPlaces.svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";
    import {Base64} from "js-base64";
    import {ui} from "$lib/state.svelte";
    import {Recipe} from "$lib/recipe";
    import {recipe} from "$lib/stores";
    import {position_of, show_line} from "$lib/places.svelte";
    import PlaceGrip from "$lib/PlaceGrip.svelte";
    import PlaceMenu from "$lib/PlaceMenu.svelte";


    let { value = [], waiting = false, change_input = (_input) => {}, plain = false } = $props();

    let text_value = $derived(!ui.decode_output ? Utils.flatten_output(value) : value.map(model =>
        model.length === 0 ? 'EMPTY MODEL' :
        model.map(atom => atom.predicate !== '__base64__' ? atom.str + '.' : Base64.decode(atom.terms[0].string))
            .join('\n')).join('\n' + consts.SYMBOLS.MODELS_SEPARATOR +'\n'));
    let errors = $derived(ui.errors_at_index.map((value, index) => value ? `#${index + 1}. ${value}` : value).filter(value => value));

    // the ingredient that had models and gave none (or the input, that has none)
    const emptied_by = $derived(value.length > 0 || errors.length > 0 || ui.input_error ? -1
        : $recipe.findIndex((ingredient, index) => ingredient.options.apply && ui.outputs[index]?.models === 0));

    // where it is on the page, if it is not there in the editor
    const note = $derived(ui.output_place !== 'recipe' && !ui.readonly_ingredients ? position_of('output', $recipe) : undefined);
</script>

<Card data-panel="output" class={['p-0', plain && 'plain-io']} data-testid="OutputPanel">
    {#if !plain}
    <CardHeader>
        <CardTitle>
            {#if ui.output_place === 'recipe'}<PlaceGrip panel="output" named />{:else}Output{/if}
            <span class="float-end">
                {#if errors.length > 0}
                    <Popover title="Errors in the Recipe">
                        {#snippet value()}
                            <div>
                                {#each errors as error, item_index (item_index)}
                                    <p><code style="white-space: pre-wrap;">{error}</code></p>
                                {/each}
                            </div>
                        {/snippet}
                        <span class="me-3 count count-error">{errors.length} {errors.length === 1 ? 'error' : 'errors'}</span>
                    </Popover>
                {:else if ui.input_error}
                    <span class="me-3 count count-error">1 error</span>
                {:else if !waiting}
                    <span class="me-3 count">{value.length} {value.length === 1 ? 'model' : 'models'}</span>
                {/if}
                <Popover title="Decode output" value="If active, Base64 encoded content in __base64__/1 instances is decoded.">
                    <Button size="sm" outline={!ui.decode_output} onclick={() => Recipe.toggle_decode_output()}>Decode</Button>
                </Popover>
                <PlaceMenu panel="output" commands={[{label: 'Use as input', icon: 'arrow-up-square',
                    onclick: () => change_input(Utils.flatten_output(value, '')), help: 'Replace input with the current content in output.'}]} />
            </span>
        </CardTitle>
    </CardHeader>
    {#if note}
        <button type="button" class="place-note" title="Go there" onclick={() => show_line('output')}>On the page: after #{note}. {$recipe[note - 1].operation}</button>
    {/if}
    {/if}
    <CardBody class="p-0">
        <div data-testid="OutputPanel-textarea">
            {#if waiting}
                <div class="baking" data-testid="OutputPanel-baking">Baking...</div>
            {:else}
            <ModelsView models={value} open_first={3} decode={ui.decode_output} text={text_value}>
                {#snippet none()}
                    {#if emptied_by !== -1 && !ui.readonly_ingredients}
                        <div class="px-3 pb-2" data-testid="OutputPanel-emptied-by">
                            <p class="emptied-by">{$recipe[emptied_by].operation === 'Search Models' ? 'The rules of this ingredient have no stable model:'
                                : 'There are no models from this ingredient on:'}</p>
                            <Button size="sm" outline onclick={() => show_ingredient(emptied_by)}>Go to #{emptied_by + 1}. {$recipe[emptied_by].operation}</Button>
                        </div>
                    {/if}
                {/snippet}
            </ModelsView>
            {/if}
            <pre class="d-test">{text_value}</pre>
        </div>
        {#if ui.stopped_at !== undefined && !ui.readonly_ingredients}
            <div class="px-3 pb-2">
                <Button size="sm" outline onclick={() => show_ingredient(ui.stopped_at)} data-testid="OutputPanel-go-to-error">
                    Go to #{ui.stopped_at + 1}. {$recipe[ui.stopped_at]?.operation}
                </Button>
            </div>
        {/if}
        {#if ui.input_error}
            <div class="px-3 pb-2"><ErrorPlaces error={ui.input_error} /></div>
        {/if}
    </CardBody>
</Card>

<style>
    .baking {
        padding: 0.375rem 0.75rem;
        color: var(--color-secondary);
    }

    .emptied-by {
        margin: 0 0 0.5rem;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }
</style>
