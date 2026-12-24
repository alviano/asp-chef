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
        checked = $bindable(),      // no default: binding a missing option (as in old links) would be an error
        group = $bindable(),
        label = undefined,
        inner = $bindable(),
        class: className = '',
        children,
        ...rest
    }: Props = $props();

    // in a group, the name for screen readers is the text before the input (unless it has a label)
    function name_from_group(element: HTMLElement) {
        if (element.hasAttribute('aria-label') || element.closest('label')?.textContent.trim()) {
            return;
        }
        const texts = [...element.closest('.input-group')?.querySelectorAll('.input-group-text') ?? []]
            .filter(text => text.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);
        const name = texts.at(-1)?.textContent.trim();
        if (name) {
            element.setAttribute('aria-label', name);
        }
    }
</script>

{#if type === 'select'}
    <select {@attach name_from_group} bind:this={inner} bind:value class={['select', className]} {...rest}>{@render children?.()}</select>
{:else if type === 'textarea'}
    <textarea {@attach name_from_group} bind:this={inner} bind:value class={['textarea', className]} {...rest}></textarea>
{:else if type === 'range'}
    <input {@attach name_from_group} bind:this={inner} type="range" bind:value class={['form-range', className]} {...rest} />
{:else if type === 'switch' || type === 'checkbox'}
    <label class="d-inline-flex align-items-center gap-2">
        <input {@attach name_from_group} bind:this={inner} type="checkbox" bind:checked
               class={[type === 'switch' ? 'toggle toggle-sm' : 'checkbox checkbox-sm', className]} {...rest} />
        {#if label}<span>{label}</span>{/if}
    </label>
{:else if type === 'radio'}
    <label class="d-inline-flex align-items-center gap-2">
        <input {@attach name_from_group} bind:this={inner} type="radio" bind:group {value} class={['radio radio-sm', className]} {...rest} />
        {#if label}<span>{label}</span>{/if}
    </label>
{:else if type === 'number'}
    <input {@attach name_from_group} bind:this={inner} type="number" bind:value class={['input', className]} {...rest} />
{:else}
    <input {@attach name_from_group} bind:this={inner} {type} bind:value class={['input', className]} {...rest} />
{/if}
