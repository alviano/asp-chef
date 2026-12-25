<script lang="ts">
    import type {Snippet} from "svelte";

    let {href = '/', class: className = '', children, ...rest}:
        {href?: string, class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<a {href} class={['navbar-brand', className]} {...rest}>{@render children?.()}</a>
