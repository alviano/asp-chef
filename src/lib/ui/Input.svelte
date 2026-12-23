<script lang="ts">
    // An input, as sveltestrap's Input (text, number, select, textarea, range, switch, checkbox, radio, ...), on daisyUI
    import type {Snippet} from "svelte";

    interface Props {
        type?: string;
        value?: any;
        checked?: boolean;
        group?: any;
        label?: string;
        inner?: HTMLElement;
        class?: string;
        children?: Snippet;
        [key: string]: unknown;
    }

    let {
        type = 'text',
        value = $bindable(),
        checked = $bindable(false),
        group = $bindable(),
        label = undefined,
        inner = $bindable(),
        class: className = '',
        children,
        ...rest
    }: Props = $props();
</script>

{#if type === 'select'}
    <select bind:this={inner} bind:value class={['select', className]} {...rest}>{@render children?.()}</select>
{:else if type === 'textarea'}
    <textarea bind:this={inner} bind:value class={['textarea', className]} {...rest}></textarea>
{:else if type === 'range'}
    <input bind:this={inner} type="range" bind:value class={['range range-sm form-range', className]} {...rest} />
{:else if type === 'switch' || type === 'checkbox'}
    <label class="d-inline-flex align-items-center gap-2">
        <input bind:this={inner} type="checkbox" bind:checked
               class={[type === 'switch' ? 'toggle toggle-sm' : 'checkbox checkbox-sm', className]} {...rest} />
        {#if label}<span>{label}</span>{/if}
    </label>
{:else if type === 'radio'}
    <label class="d-inline-flex align-items-center gap-2">
        <input bind:this={inner} type="radio" bind:group {value} class={['radio radio-sm', className]} {...rest} />
        {#if label}<span>{label}</span>{/if}
    </label>
{:else if type === 'number'}
    <input bind:this={inner} type="number" bind:value class={['input', className]} {...rest} />
{:else}
    <input bind:this={inner} {type} bind:value class={['input', className]} {...rest} />
{/if}
