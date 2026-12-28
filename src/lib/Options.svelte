<script lang="ts">
    // The options of an ingredient: the main ones always visible, the others in a list that opens.
    // While the list is closed, the options that were changed are named beside its title.
    import type {Snippet} from "svelte";
    import {tick} from "svelte";
    import type {DefaultExtraOptions} from "$lib/core/operation";
    import {type Field, help_of, is_changed, is_switch, shown_value, summary_of} from "$lib/options";
    import {ui} from "$lib/state.svelte";
    import {Icon, Input} from "$lib/ui";

    interface Props {
        id: string | undefined;
        options: any;
        defaults: DefaultExtraOptions;
        fields: Field[];
        onedit: () => void;
        children?: Snippet;     // more rows, at the end of the open list
    }

    let {id, options = $bindable(), defaults, fields, onedit, children}: Props = $props();

    const uid = $props.id();
    const open = $derived(!!ui.open_options[id]);
    const main = $derived(fields.filter(field => field.main));
    const others = $derived(fields.filter(field => !field.main));
    const changed = $derived(others.filter(field => is_changed(field, options, defaults)));

    async function open_at(field: Field) {
        ui.open_options[id] = true;
        await tick();
        document.getElementById(`${uid}-${field.key}`)?.focus();
    }

    function set(field: Field, value: unknown) {
        options[field.key] = value;
        field.onset?.(value);
        onedit();
    }
</script>

{#snippet row(field: Field)}
    {const common = $derived({
        id: `${uid}-${field.key}`,
        disabled: field.disabled,
        'aria-describedby': field.wide ? undefined : `${uid}-${field.key}-help`,
        'data-testid': field.testid,
    })}
    <div class={['option-row', field.wide && 'option-row-wide']}>
        <label for={common.id}>{field.label}</label>
        <div class="option-control">
            {#if is_switch(field, defaults)}
                {const checked = $derived(shown_value(field, options, defaults))}
                <input type="checkbox" class="checkbox checkbox-sm" {checked} {...common}
                       onchange={() => set(field, field.inverted ? checked : !checked)} />
            {:else if field.choices}
                <Input type="select" bind:value={options[field.key]} onchange={onedit} {...common}>
                    {#each field.choices as [value, text] (value)}
                        <option {value} disabled={field.unavailable?.includes(value)}>{text}</option>
                    {/each}
                </Input>
            {:else if field.min !== undefined}
                <Input type="number" min={field.min} max={field.max} step={field.step} bind:value={options[field.key]} oninput={onedit} {...common} />
            {:else}
                <Input type="text" placeholder={field.placeholder} bind:value={options[field.key]} oninput={() => { field.onset?.(options[field.key]); onedit(); }} {...common} />
            {/if}
        </div>
        {#if !field.wide}
            <span class="option-help" id="{uid}-{field.key}-help">{help_of(field, defaults)}</span>
        {/if}
    </div>
{/snippet}

<div class="options" data-testid="Options">
    {#each main as field (field.key)}
        {@render row(field)}
    {/each}
    {#if others.length > 0}
        <div class="options-title">
            <button type="button" class="options-toggle" aria-expanded={open} data-testid="Options-toggle"
                    onclick={() => { ui.open_options[id] = !open; }}>
                <Icon name={open ? 'chevron-down' : 'chevron-right'} />
                Options
            </button>
            {#if !open}
                {#each changed as field (field.key)}
                    <button type="button" class="option-changed" title="Change this option" data-testid="Options-changed"
                            onclick={() => open_at(field)}>{summary_of(field, options, defaults)}</button>
                {/each}
            {/if}
        </div>
        {#if open}
            {#each others as field (field.key)}
                {@render row(field)}
            {/each}
            {@render children?.()}
        {/if}
    {/if}
</div>
