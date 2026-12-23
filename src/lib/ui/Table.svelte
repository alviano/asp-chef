<script lang="ts">
    import type {Snippet} from "svelte";

    let {bordered = false, size = undefined, class: className = '', children, ...rest}:
        {bordered?: boolean, size?: string, class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<table class={['table', bordered && 'table-bordered', size === 'sm' && 'table-sm', className]} {...rest}>
    {@render children?.()}
</table>
