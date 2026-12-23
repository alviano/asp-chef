<script lang="ts">
    import type {Snippet} from "svelte";

    let {color = 'dark', class: className = '', children, ...rest}:
        {color?: string, class?: string, children?: Snippet, [key: string]: unknown} = $props();
    // `dark` and `expand` (sveltestrap) are accepted: the navbar of the app is always dark and expanded
    const {dark: _dark, expand: _expand, ...attributes} = $derived(rest);
</script>

<nav class={['navbar', color === 'dark' && 'bg-dark', className]} {...attributes}>{@render children?.()}</nav>
