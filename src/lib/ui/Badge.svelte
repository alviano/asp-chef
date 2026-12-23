<script lang="ts">
    import type {Snippet} from "svelte";

    let {color = 'secondary', class: className = '', children, ...rest}:
        {color?: string, class?: string, children?: Snippet, [key: string]: unknown} = $props();

    // full class names, so that Tailwind finds them
    const COLORS = {
        primary: 'badge-primary', secondary: 'badge-secondary', success: 'badge-success', danger: 'badge-error',
        warning: 'badge-warning', info: 'badge-info', light: 'badge-ghost', dark: 'badge-neutral',
    };
</script>

<!-- sveltestrap accepted extra classes after the color, e.g. color="warning me-2" -->
<span class={['badge badge-sm', COLORS[color.split(' ')[0]] ?? '', color.split(' ').slice(1), className]} {...rest}>{@render children?.()}</span>
