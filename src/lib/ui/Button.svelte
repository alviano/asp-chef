<script lang="ts">
    // A button (a link with href), as sveltestrap's Button, on daisyUI
    import type {Snippet} from "svelte";

    interface Props {
        color?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'light' | 'dark' | 'link' | string;
        outline?: boolean;
        size?: 'sm' | 'lg' | string;
        block?: boolean;
        active?: boolean;
        href?: string;
        class?: string;
        children?: Snippet;
        [key: string]: unknown;
    }

    let {
        color = 'secondary',
        outline = false,
        size = undefined,
        block = false,
        active = false,
        href = undefined,
        class: className = '',
        children,
        ...rest
    }: Props = $props();

    // full class names, so that Tailwind finds them
    const COLORS = {
        primary: 'btn-primary', secondary: 'btn-secondary', success: 'btn-success', danger: 'btn-error',
        warning: 'btn-warning', info: 'btn-info', light: 'btn-light', dark: 'btn-neutral', link: 'btn-link',
    };
    const SIZES = {sm: 'btn-sm', lg: 'btn-lg'};

    // sveltestrap accepted extra classes after the color, e.g. color="warning me-2"
    const classes = $derived([
        'btn', COLORS[color.split(' ')[0]] ?? '', color.split(' ').slice(1), outline && 'btn-outline', SIZES[size] ?? '', block && 'btn-block',
        active && 'btn-active', className,
    ]);
</script>

{#if href}
    <a {href} class={classes} {...rest}>{@render children?.()}</a>
{:else}
    <button class={classes} {...rest}>{@render children?.()}</button>
{/if}
