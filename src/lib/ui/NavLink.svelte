<script lang="ts">
    // A link of a Nav, as sveltestrap's NavLink: without href, a click does not navigate (the URL holds the recipe)
    import type {Snippet} from "svelte";

    let {href = '#', active = false, disabled = false, onclick = undefined, class: className = '', children, ...rest}:
        {href?: string, active?: boolean, disabled?: boolean, onclick?: (event: MouseEvent) => void, class?: string,
         children?: Snippet, [key: string]: unknown} = $props();

    function handle_click(event: MouseEvent) {
        if (disabled) {
            event.preventDefault();
            return;
        }
        if (href === '#') {
            event.preventDefault();
        }
        onclick?.(event);
    }
</script>

<a {href} class={['nav-link', active && 'active', disabled && 'disabled', className]} onclick={handle_click} {...rest}>
    {@render children?.()}
</a>
