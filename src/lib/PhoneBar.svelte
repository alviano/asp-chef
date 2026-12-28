<script lang="ts">
    // On a phone, at the bottom of the editor: which part is shown, and a button to add ingredients.
    import {phone, show_part, type Part} from "$lib/phone.svelte";
    import {NAMES, PANELS, place_of} from "$lib/places.svelte";
    import {ui} from "$lib/state.svelte";
    import {Icon} from "$lib/ui";

    const ICONS: Record<Part, string> = {input: 'box-arrow-in-right', recipe: 'list-ol', output: 'box-arrow-right'};
    // Input and Output in the recipe are seen there
    const parts = $derived((['input', 'recipe', 'output'] as Part[]).filter(part => part === 'recipe' || place_of(part) === 'side'));
    const errors = $derived(ui.input_error || ui.errors_at_index.some(error => error));

    // the shown part is no longer at the side
    $effect(() => {
        if (!parts.includes(phone.part)) {
            phone.part = 'recipe';
        }
    });
</script>

<nav class="phone-bar d-print-none" aria-label="Parts of the recipe" data-testid="PhoneBar">
    {#each parts as part (part)}
        <button type="button" aria-current={phone.part === part ? 'true' : undefined} onclick={() => show_part(part)}>
            <span class="phone-icon" aria-hidden="true">
                <Icon name={ICONS[part]} />
                {#if part === 'output' && errors}<span class="phone-dot"></span>{/if}
            </span>
            {part === 'recipe' ? 'Recipe' : NAMES[PANELS.find(panel => panel === part)]}
        </button>
    {/each}
    {#if !ui.readonly_ingredients}
        <button type="button" class="phone-add" aria-label="Add an ingredient" onclick={() => { ui.palette = {}; }} data-testid="PhoneBar-add">
            <span class="phone-icon" aria-hidden="true"><Icon name="plus-lg" /></span>
            Add
        </button>
    {/if}
</nav>

<style>
    .phone-bar {
        flex: none;
        display: flex;
        padding-bottom: env(safe-area-inset-bottom);
        background-color: var(--color-base-100);
        border-top: 1px solid var(--color-base-300);
    }

    button {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.125rem;
        padding: 0.375rem 0 0.5rem;
        font-size: 0.75rem;
        font-weight: 500;
        color: var(--color-secondary);
        cursor: pointer;
    }

    .phone-icon {
        position: relative;
        padding: 0.0625rem 1rem;
        border-radius: 99px;
        font-size: 1.125rem;
        line-height: 1.5rem;
    }

    button[aria-current] {
        color: var(--color-primary);
    }

    button[aria-current] .phone-icon {
        background-color: var(--color-on);
    }

    .phone-add {
        color: var(--color-warning);
    }

    .phone-dot {
        position: absolute;
        top: 0.125rem;
        right: 0.625rem;
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 99px;
        background-color: var(--color-error);
    }
</style>
