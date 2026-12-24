<script lang="ts">
    import type {Snippet} from "svelte";

    let {color: _color = undefined, class: className = '', children, ...rest}:
        {color?: string, class?: string, children?: Snippet, [key: string]: unknown} = $props();
    // `dark` and `expand` (sveltestrap) are accepted: the navbar of the app is always light and expanded
    const {dark: _dark, expand: _expand, ...attributes} = $derived(rest);
</script>

<!-- as sveltestrap: the content in a fluid container (Bootstrap's paddings) -->
<nav class={['navbar', className]} {...attributes}>
    <div class="container-fluid navbar-content">{@render children?.()}</div>
</nav>
