<script lang="ts">
    // A button (a link with href), as sveltestrap's Button, on daisyUI
    import type {Snippet} from "svelte";

    interface Props {
        color?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'light' | 'dark' | 'link' | string;
        /** For a button that turns something on and off: false when it is on. Otherwise, a plain button with a border. */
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
        outline = undefined,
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
    // most buttons are quiet; the filled ones are for what matters (primary, success, info)
    function quiet(color: string) {
        const kind = {secondary: '', danger: '-danger', warning: '-warning'}[color];
        if (kind === undefined) {
            return undefined;
        }
        return outline === undefined ? (kind === '-warning' ? 'btn-on btn-on-warning' : `btn-quiet ${kind && 'btn-quiet-danger'}`)
            : outline ? `btn-off ${kind && 'btn-quiet-danger'}` : {'': 'btn-on', '-danger': 'btn-on btn-on-danger', '-warning': 'btn-on btn-on-warning'}[kind];
    }
    const SIZES = {sm: 'btn-sm', lg: 'btn-lg'};

    const name = $derived(color.replace(/^outline-/, '').split(' ')[0]);
    // sveltestrap accepted extra classes after the color, e.g. color="warning me-2"
    const classes = $derived([
        'btn', quiet(name) ?? [COLORS[name] ?? '', outline && 'btn-outline'], color.split(' ').slice(1), SIZES[size] ?? '', block && 'btn-block',
        active && 'btn-active', className,
    ]);
</script>

{#if href}
    <a {href} class={classes} {...rest}>{@render children?.()}</a>
{:else}
    <button class={classes} {...rest}>{@render children?.()}</button>
{/if}
