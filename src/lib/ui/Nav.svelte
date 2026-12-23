<script lang="ts">
    import type {Snippet} from "svelte";

    let {tabs = false, navbar = false, class: className = '', children, ...rest}:
        {tabs?: boolean, navbar?: boolean, class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<ul class={['nav', tabs && 'nav-tabs', navbar && 'navbar-nav', className]} {...rest}>{@render children?.()}</ul>
