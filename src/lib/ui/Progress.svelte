<script lang="ts">
    // A progress bar, as sveltestrap's Progress: `multi` groups several `bar`s
    import type {Snippet} from "svelte";

    interface Props {
        value?: number;
        max?: number;
        label?: string;     // name for screen readers
        color?: string;
        bar?: boolean;
        multi?: boolean;
        animated?: boolean;
        striped?: boolean;
        class?: string;
        style?: string;
        children?: Snippet;
        [key: string]: unknown;
    }

    let {
        value = 0, max = 100, label = 'Progress', color = undefined, bar = false, multi = false, animated = false, striped = false,
        class: className = '', style = '', children, ...rest
    }: Props = $props();

    // full class names, so that Tailwind finds them
    const COLORS = {
        primary: 'bg-primary', secondary: 'bg-secondary', success: 'bg-success', danger: 'bg-error',
        warning: 'bg-warning', info: 'bg-info', dark: 'bg-neutral',
    };
    const percent = $derived(max > 0 ? Math.min(100, Math.max(0, value / max * 100)) : 0);
</script>

{#snippet the_bar()}
    <div class={['progress-bar', COLORS[color] ?? '', (striped || animated) && 'progress-bar-striped',
                 animated && 'progress-bar-animated', bar && className]}
         style="width: {percent}%; {bar ? style : ''}" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0}
         aria-valuemax={max} {...(bar ? rest : {})}>
        {@render children?.()}
    </div>
{/snippet}

{#if bar}
    {@render the_bar()}
{:else if multi}
    <div class={['progress', className]} {style} {...rest}>{@render children?.()}</div>
{:else}
    <div class={['progress', className]} {style} {...rest}>{@render the_bar()}</div>
{/if}
