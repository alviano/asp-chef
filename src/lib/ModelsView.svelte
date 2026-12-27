<script lang="ts">
    // Models, one under the other: each one opens and closes, and the first ones only are in the page.
    import {tokens_of} from "$lib/atom_tokens";
    import {error_of, type Atom, type Model} from "$lib/core/atoms";
    import {format_models} from "$lib/core/pipeline";
    import {Icon} from "$lib/ui";
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";
    import type {Snippet} from "svelte";

    interface Props {
        models: Model[];
        open_first?: number;    // so many models are open at first, if there are more than FEW (default: none)
        decode?: boolean;       // shows the content of __base64__ atoms
        text?: string;          // to copy (default: the models)
        none?: Snippet;         // after NO MODELS
    }

    let {models, open_first = 0, decode = false, text = undefined, none = undefined}: Props = $props();

    const FEW = 3;              // so many models are open at first
    const MODELS = 50;          // in the page, at each step
    const ATOMS = 200;          // of each open model, at each step
    const ATOM_LENGTH = 300;    // e.g., encoded content is very long
    const PREVIEW_LENGTH = 200;

    let number_of_models = $state(MODELS);
    let all_open: boolean | undefined = $state();                   // chosen with the button
    let opened: Record<number, boolean> = $state({});               // chosen one by one
    let numbers_of_atoms: Record<number, number> = $state({});      // those in the page, if more than usual

    let whole: Record<string, boolean> = $state({});                // long atoms shown to the end

    const number_open = $derived(models.length <= FEW ? models.length : open_first);
    const is_open = (position: number) => models.length === 1 || (opened[position] ?? all_open ?? position < number_open);
    const number_shown_open = $derived(models.slice(0, number_of_models).filter((_, position) => is_open(position)).length);

    const encoded = (atom: Atom) => decode && atom.predicate === '__base64__' && atom.terms?.[0]?.string !== undefined;

    function set_all(open: boolean) {
        all_open = open;
        opened = {};
    }

    function preview(model: Model): string {
        let res = '';
        for (const atom of model) {
            if (res.length > PREVIEW_LENGTH) {
                break;
            }
            res += `${atom.str.slice(0, PREVIEW_LENGTH)}. `;
        }
        return res;
    }

    async function copy() {
        await navigator.clipboard.writeText(text ?? format_models(models));
        Utils.snackbar(models.length === 1 ? "Model ready to be pasted!" : "Models ready to be pasted!", {color: 'success'});
    }

    const plural = (number: number, name: string) => `${number} ${name}${number === 1 ? '' : 's'}`;
</script>

{#snippet atom_text(atom: Atom, key: string)}
    {const text = $derived(encoded(atom) ? Base64.decode(atom.terms[0].string) : atom.str)}
    {const cut = $derived(!whole[key] && text.length > ATOM_LENGTH)}
    {const visible = $derived(cut ? text.slice(0, ATOM_LENGTH) : text)}
    <span class="atom">{#if encoded(atom)}{visible}{:else}{#each tokens_of(visible) as token, token_index (token_index)}<span class="token-{token.kind}">{token.text}</span>{/each}{/if}{#if cut}<button type="button" class="cut" title="Show it to the end" onclick={() => { whole[key] = true; }}>… {plural(text.length - ATOM_LENGTH, 'more character')}</button>{:else if !encoded(atom)}.{/if}{'\n'}</span>
{/snippet}

{#snippet atoms_of(model: Model, position: number)}
    {const shown = $derived(numbers_of_atoms[position] ?? ATOMS)}
    {#if error_of(model)}
        <div class="error">{model.filter(atom => error_of([atom])).map(atom => atom.str).join('\n')}</div>
    {:else if model.length === 0}
        <div class="empty">EMPTY MODEL</div>
    {:else}
        <pre class="atoms">{#each model.slice(0, shown) as atom, atom_index (atom_index)}{@render atom_text(atom, `${position}.${atom_index}`)}{/each}</pre>

        {#if model.length > shown}
            <button type="button" class="more" onclick={() => { numbers_of_atoms[position] = shown + 5 * ATOMS; }}>
                {plural(model.length - shown, 'more atom')}
            </button>
        {/if}
    {/if}
{/snippet}

<div class="models">
    {#if models.length > 0}
    <div class="peek-actions">
        {#if models.length > 1}
            {#if number_shown_open < Math.min(models.length, number_of_models)}
                <button type="button" onclick={() => set_all(true)} data-testid="ModelsPeek-open">Open all</button>
            {/if}
            {#if number_shown_open > 0}
                <button type="button" onclick={() => set_all(false)} data-testid="ModelsPeek-close">Close all</button>
            {/if}
        {/if}
        <button type="button" onclick={copy} title="Copy as text{models.length > 1 ? ', separated by §' : ''}" data-testid="ModelsPeek-copy">Copy</button>
    </div>
    {:else}
        <div class="empty">NO MODELS</div>
        {@render none?.()}
    {/if}
    {#each models.slice(0, number_of_models) as model, position (position)}
        {const open = $derived(is_open(position))}
        <div class="model" data-testid="ModelsPeek-model">
            {#if models.length > 1}
                <button type="button" class="model-title" aria-expanded={open} onclick={() => { opened[position] = !open; }}>
                    <Icon name={open ? 'chevron-down' : 'chevron-right'} />
                    <span class="model-number">Model {position + 1}</span>
                    <span class="model-size">{error_of(model) ? 'error' : plural(model.length, 'atom')}</span>
                    {#if !open}<span class="model-preview">{preview(model)}</span>{/if}
                </button>
            {/if}
            {#if open}
                {@render atoms_of(model, position)}
            {/if}
        </div>
    {/each}
    {#if models.length > number_of_models}
        <button type="button" class="more" onclick={() => { number_of_models += 2 * MODELS; }} data-testid="ModelsPeek-more">
            {plural(models.length - number_of_models, 'more model')}
        </button>
    {/if}
</div>

<style>
    .models {
        font-size: 0.8125rem;
    }

    /* always visible, on the right of the first line */
    .peek-actions {
        position: sticky;
        top: 0;
        z-index: 1;
        float: right;
        display: flex;
        gap: 0.75rem;
        padding: 0.375rem 0.75rem;
        background-color: var(--color-base-100);
        border-radius: var(--radius-box);
    }

    .peek-actions button, .more {
        font-size: 0.75rem;
        line-height: 1.25rem;
        color: var(--color-link);
        cursor: pointer;
    }

    .peek-actions button:hover, .more:hover {
        text-decoration: underline;
    }

    .model + .model {
        border-top: 2px dashed var(--color-base-300);
    }

    .model-title {
        display: flex;
        align-items: baseline;
        gap: 0.5rem;
        width: 100%;
        padding: 0.375rem 0.75rem;
        text-align: left;
        white-space: nowrap;
        cursor: pointer;
    }

    .peek-actions + .model .model-title {
        width: calc(100% - 12.5rem);
    }

    .model-title:hover .model-number {
        text-decoration: underline;
    }

    .model-number {
        font-weight: 500;
    }

    .model-size {
        font-size: 0.75rem;
        color: var(--color-secondary);
    }

    .model-preview {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        font-family: var(--font-mono);
        font-size: 0.75rem;
        text-overflow: ellipsis;
        color: var(--color-secondary);
    }

    .atoms, .empty, .error {
        margin: 0;
        padding: 0.375rem 0.75rem;
        background: none;
        border: none;
        font-family: monospace;     /* as in the editors */
        font-size: 0.8125rem;
        line-height: 1.25rem;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    .model-title + .atoms, .model-title + .empty, .model-title + .error {
        padding: 0 0.75rem 0.5rem 2.125rem;
    }

    .empty {
        color: var(--color-secondary);
    }

    .error {
        color: var(--color-error);
    }

    .cut {
        font-family: var(--font-sans);
        font-size: 0.75rem;
        color: var(--color-link);
        cursor: pointer;
    }

    .more {
        display: block;
        padding: 0 0.75rem 0.5rem;
    }

    .token-name {
        color: var(--color-info);
    }

    .token-number {
        color: var(--color-warning);
    }

    .token-string {
        color: var(--color-link);
    }
</style>
