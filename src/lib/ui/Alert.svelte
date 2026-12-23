<script lang="ts">
    import type {Snippet} from "svelte";

    let {color = 'success', fade: _fade = true, isOpen = true, class: className = '', children, ...rest}:
        {color?: string, fade?: boolean, isOpen?: boolean, class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

{#if isOpen}
    <div role="alert" class={['bs-alert', `alert-${color}`, className]} {...rest}>{@render children?.()}</div>
{/if}
