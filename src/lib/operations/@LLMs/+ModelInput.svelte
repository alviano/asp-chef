<script lang="ts">
    // The name of a model, with a list that opens: written and chosen, or only chosen.
    import {tick, untrack} from "svelte";

    interface Props {
        value: string;
        models: string[];
        onchoose: (model: string) => void;
        free?: boolean;             // also a name that is not in the list
        loaded?: string | null;     // the model in use, marked in the list
        disabled?: boolean;
        placeholder?: string;
        testid?: string;
        note?: string;              // under the list, or in its place
        action?: {text: string, run: () => void};
        onopen?: () => void;
        open?: boolean;             // the list
        invalid?: boolean;
    }

    let {value, models, onchoose, free = false, loaded, disabled = false, placeholder, testid, note, action, onopen, open = $bindable(false), invalid = false}: Props = $props();

    const uid = $props.id();
    let input = $state.raw<HTMLInputElement>();
    let search = $state.raw<string>();      // what is being written: undefined shows all the models
    let highlighted = $state.raw(-1);

    const found = $derived(search?.trim() ? models.filter(model => model.toLowerCase().includes(search.trim().toLowerCase())) : models);

    async function show(index: number) {
        highlighted = index;
        await tick();
        document.getElementById(`${uid}-${index}`)?.scrollIntoView({block: 'nearest'});
    }

    function open_list() {
        if (open || disabled) return;
        open = true;
        search = undefined;
        onopen?.();
        show(models.indexOf(value));
    }

    /** The user goes to the list, from elsewhere. */
    export function go() {
        input?.focus();
        open_list();
    }

    function close() {
        open = false;
        search = undefined;
        highlighted = -1;
    }

    // the list arrives while it is open
    $effect(() => {
        const at = models.indexOf(untrack(() => value));
        untrack(() => { if (open && search === undefined) show(at); });
    });

    function write(text: string) {
        open = true;
        search = text;
        highlighted = free ? -1 : 0;        // written names are fine: Enter does not change them
        if (free) onchoose(text);
    }

    function choose(model: string) {
        onchoose(model);
        input?.focus();
        close();        // after the focus, that opens the list
    }

    function keydown(event: KeyboardEvent) {
        if (event.key === 'Escape' && open) {
            close();
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (!open) {
                open_list();
            } else if (found.length > 0) {
                const next = highlighted + (event.key === 'ArrowDown' ? 1 : -1);
                show(next < 0 ? found.length - 1 : next % found.length);
            }
        } else if (event.key === 'Enter' && open && found[highlighted] !== undefined) {
            choose(found[highlighted]);
        } else {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    }
</script>

<div class="model-autocomplete-wrapper">
    <input bind:this={input} type="text" class={["input w-100", {"input-error": invalid}]} aria-invalid={invalid || undefined} value={search ?? value} {placeholder} {disabled} data-testid={testid}
           role="combobox" aria-label="Model" aria-expanded={open} aria-controls="{uid}-list" aria-autocomplete="list"
           aria-activedescendant={open && highlighted >= 0 ? `${uid}-${highlighted}` : undefined} autocomplete="off" spellcheck="false"
           oninput={event => write(event.currentTarget.value)} onfocus={open_list} onclick={open_list} onkeydown={keydown} onblur={close} />
    {#if open && !disabled}
        <!-- the focus stays in the input -->
        <div class="model-autocomplete" role="presentation" onmousedown={event => event.preventDefault()}>
            <div id="{uid}-list" role="listbox" aria-label="Models">
                {#each found as model, index (model)}
                    <div id="{uid}-{index}" role="option" tabindex="-1" aria-selected={model === value}
                         class={['model-autocomplete-item', {'active-model': model === value, highlighted: index === highlighted}]}
                         onclick={() => choose(model)} onkeydown={undefined}>
                        <span class="model-autocomplete-item-name">{model}</span>
                        {#if model === loaded}
                            <span class="model-autocomplete-loaded">loaded</span>
                        {/if}
                    </div>
                {/each}
            </div>
            {#if note || action || found.length === 0}
                <div class="model-autocomplete-empty" role="status">
                    {note ?? (action ? '' : free ? 'No other model has this name' : 'No matching models')}
                    {#if action}
                        <button type="button" class="btn btn-sm" tabindex="-1" onclick={action.run}>{action.text}</button>
                    {/if}
                </div>
            {/if}
        </div>
    {/if}
</div>
