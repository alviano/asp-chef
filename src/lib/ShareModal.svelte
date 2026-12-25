<script lang="ts">
    // Share the recipe: what readers see (the editor or a page), and the links.
    import {Recipe} from "$lib/recipe";
    import {after, place_of, position_of, type Panel} from "$lib/places.svelte";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Button, Icon, Modal, ModalBody, ModalFooter, ModalHeader} from "$lib/ui";
    import {PAGE, type PageColors, type Place} from "$lib/view";

    interface Props {
        open?: boolean;
        copy_link: (url: string) => void;
        copy_short_link: (url: string) => void;
    }

    let {open = $bindable(false), copy_link, copy_short_link}: Props = $props();

    let as_page = $state(false);
    // of the page: what has a place in the recipe is there also for the readers, what is at the side usually is for the author
    let input_place: Place | undefined = $state();
    let output_place: Place | undefined = $state();
    const default_place = (panel: Panel): Place => place_of(panel) === 'recipe' || after(panel) !== undefined ? 'recipe' : 'hidden';
    const page_input = $derived(input_place ?? default_place('input'));
    const page_output = $derived(output_place ?? default_place('output'));

    let page_colors: PageColors | undefined = $state();
    const colors = $derived(page_colors ?? ui.page_colors);

    const url = () => as_page ? Recipe.link_with_view({...PAGE, page_colors: colors, input_place: page_input, output_place: page_output}) : Recipe.as_url();

    const where = (panel: Panel, usual: string) => {
        const position = position_of(panel, $recipe);
        return position === undefined ? usual : `After #${position}. ${$recipe[position - 1].operation}.`;
    };
    const INPUT_HELP: Record<Place, string> = $derived({
        hidden: 'Readers see the results only.',
        recipe: `${where('input', 'At the start of the page.')} Readers can change it, and the recipe runs again.`,
        side: 'In a column. Readers can change it, and the recipe runs again.',
    });
    const OUTPUT_HELP: Record<Place, string> = $derived({
        hidden: 'Hide it when a graph or a table already shows the result.',
        recipe: where('output', 'After the last ingredient.'),
        side: 'In a column.',
    });

    const COLORS_HELP: Record<PageColors, string> = {
        light: 'The same for all readers.',
        dark: 'The same for all readers. Charts, graphs and tables stay on a light sheet.',
        reader: 'Light or dark, as the system of who reads. Check the page in both.',
    };

    const close = () => { open = false; };
</script>

{#snippet choice(name: string, label: string, help: string, options: [string, string][], value: string, change: (value: string) => void)}
    <fieldset class="share-row" data-testid="Share-{name}" aria-describedby="share-{name}-help">
        <legend class="share-label">{label}</legend>
        <span class="share-options">
            {#each options as [option, text] (option)}
                <label><input type="radio" name="share-{name}" value={option} checked={value === option} onchange={() => change(option)} />{text}</label>
            {/each}
        </span>
        <p class="share-help" id="share-{name}-help">{help}</p>
    </fieldset>
{/snippet}

<Modal isOpen={open} toggle={close}>
    <ModalHeader toggle={close}>Share</ModalHeader>
    <ModalBody>
        <p class="share-help">The link contains the whole recipe. Your own view does not change.</p>
        {@render choice('view', 'Readers see', as_page ?
            'The results, without title bars and editing. Readers can still open the editor from the menu of the page.' :
            'The recipe as you see it now, with the same panels.',
            [['editor', 'The editor'], ['page', 'A page']], as_page ? 'page' : 'editor', (value) => { as_page = value === 'page'; })}
        {#if as_page}
            {@render choice('input', 'Input', INPUT_HELP[page_input],
                [['hidden', 'Hidden'], ['recipe', 'In the page'], ['side', 'At the side']], page_input, (value) => { input_place = value as Place; })}
            {@render choice('output', 'Output', OUTPUT_HELP[page_output],
                [['hidden', 'Hidden'], ['recipe', position_of('output', $recipe) === undefined ? 'At the end' : 'In the page'], ['side', 'At the side']], page_output, (value) => { output_place = value as Place; })}
            {@render choice('colors', 'Colors', COLORS_HELP[colors],
                [['light', 'Light'], ['dark', 'Dark'], ['reader', "Reader's"]], colors, (value) => { page_colors = value as PageColors; })}
        {/if}
        <details class="share-help share-more">
            <summary>About the links</summary>
            <p>A link also runs in a terminal, with Node: <code>npx asp-chef '&lt;recipe URL&gt;'</code></p>
            <p>
                For a short link, the recipe is saved on GitHub (according to the options): a GitHub API token with write
                permission is required (use an ad-hoc repository). <strong>Don't include sensitive data.</strong>
                If the path has a recipe of version 1, that one is kept in the folder <code>v1</code>, where recipes of
                version 1 find it.
            </p>
        </details>
    </ModalBody>
    <ModalFooter>
        <Button outline class="no-underline" href={url()} target="_blank" data-testid="Share-preview"><Icon name="eye" /> Preview</Button>
        <Button outline onclick={() => { close(); copy_short_link(url()); }} data-testid="Share-short"><Icon name="arrows-angle-contract" /> Copy short link</Button>
        <Button color="primary" onclick={() => { close(); copy_link(url()); }} data-testid="Share-copy"><Icon name="clipboard-plus" /> Copy link</Button>
    </ModalFooter>
</Modal>

<style>
    .share-row {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        gap: 0.375rem 1rem;
        padding: 0.875rem 0;
        border-bottom: 1px solid var(--color-base-300);
    }

    .share-label {
        float: left;
        font-size: 0.875rem;
        font-weight: 500;
    }

    .share-options {
        grid-column: 2;
        display: inline-flex;
        padding: 0.1875rem;
        border-radius: var(--radius-field);
        background-color: var(--color-base-300);
    }

    .share-options label {
        padding: 0.25rem 0.75rem;
        border-radius: calc(var(--radius-field) - 0.125rem);
        font-size: 0.8125rem;
        color: var(--color-secondary);
        cursor: pointer;
    }

    .share-options label:has(:checked) {
        font-weight: 500;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
    }

    .share-options label:has(:focus-visible) {
        outline: 2px solid var(--color-primary);
        outline-offset: 1px;
    }

    .share-options input {
        position: absolute;
        opacity: 0;
    }

    .share-help {
        grid-column: 1 / -1;
        margin: 0;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }

    .share-more {
        margin-top: 0.75rem;
    }

    .share-more summary {
        cursor: pointer;
    }

    .share-more p {
        margin: 0.5rem 0 0;
    }

    @media (max-width: 30rem) {
        .share-row {
            grid-template-columns: 1fr;
        }

        .share-options {
            grid-column: 1;
            justify-self: start;
        }
    }
</style>
