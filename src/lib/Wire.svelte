<script lang="ts">
    // A dashed line from something beside the recipe to a line in the recipe, in the space between the columns: it never goes
    // over the ingredients. If the line in the recipe is out of view, it ends in a button that goes there (or just ends).
    import {pill_top} from "$lib/pills";
    import {Icon} from "$lib/ui";

    interface Props {
        from: () => DOMRect | undefined;
        from_top?: number;          // where it starts, from the top of `from` (default: in the middle)
        to: () => Element | null;
        side: 'left' | 'right';     // of the recipe
        space: number;              // of the vertical part, from that side (the ingredients start at 12)
        color: string;
        color_soft?: string;
        pill?: string;              // the text of the button
        name: string;
    }

    let {from: source_of, from_top = undefined, to, side, space, color, color_soft = undefined, pill: text = undefined, name}: Props = $props();

    const RADIUS = 8;       // of the corners

    let button: HTMLElement | undefined = $state();
    let path = $state('');
    let start = $state.raw({x: 0, y: 0});
    let last = '';          // what is shown
    // where the button is, if the line in the recipe is out of view
    let out_of_view: {left: number, top: number, above: boolean} | undefined = $state.raw();

    function place() {
        const element = document.getElementById('recipe_panel_column');
        const column = element?.getBoundingClientRect();
        const target = to()?.getBoundingClientRect();
        const source = source_of();
        if (!column || !target || !source) {
            path = last = '';
            out_of_view = undefined;
            return;
        }
        const left = side === 'left';
        const forward = left ? 1 : -1;
        const x = left ? column.left + space : column.left + element.clientWidth - space;   // not on the scrollbar
        const from = {x: left ? source.right : source.left, y: source.top + (from_top ?? source.height / 2)};
        const y = target.top + target.height / 2;
        const above = y < column.top + 8, below = y > column.bottom - 8;
        const width = button?.offsetWidth ?? 0;
        const pill = above || below
            ? {left: x, top: pill_top(`${name}-go`, column, above, left ? x : x - width, width), above} : undefined;
        const end = pill && !text ? {x, y: above ? column.top : column.bottom}
            : {x: pill ? pill.left + 12 * forward : left ? target.left : target.right, y: pill ? pill.top + 16 : y};
        const down = Math.sign(end.y - from.y);
        const r = Math.min(RADIUS, Math.abs(end.y - from.y) / 2);
        const r_end = Math.min(r, Math.abs(end.x - x));
        const new_path = `M${from.x} ${from.y} H${x - forward * r} Q${x} ${from.y} ${x} ${from.y + r * down} V${end.y - r_end * down}`
            + (end.x === x ? '' : ` Q${x} ${end.y} ${x + forward * r_end} ${end.y} H${end.x}`);
        if (new_path !== last) {
            path = last = new_path;
            start = from;
            out_of_view = pill;
        }
    }

    // Many things move it (scrolling, sizes, animations, dragging, the pointer): it is placed again before each frame.
    // Not with a ResizeObserver: those of the ingredients change the sizes, and the browser reports a loop.
    $effect(() => {
        let frame = requestAnimationFrame(function follow() {
            place();
            frame = requestAnimationFrame(follow);
        });
        return () => cancelAnimationFrame(frame);
    });
</script>

{#if path}
    <svg class="wire d-print-none" aria-hidden="true" data-testid="{name}Wire" style="--wire: {color};">
        <path d={path} />
        <circle cx={start.x} cy={start.y} r="4" />
    </svg>
{/if}
{#if out_of_view && text}
    <button type="button" class={['wire-pill d-print-none', side === 'right' && 'wire-pill-right']} bind:this={button}
            style="left: {out_of_view.left}px; top: {out_of_view.top}px; --wire: {color}; --wire-soft: {color_soft};"
            onclick={() => to()?.scrollIntoView({behavior: 'smooth', block: 'center'})} data-testid="{name}-go">
        <Icon name={out_of_view.above ? 'arrow-up' : 'arrow-down'} />
        {text}
    </button>
{/if}

<style>
    .wire {
        position: fixed;
        inset: 0;
        z-index: 4;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
    }

    path {
        fill: none;
        stroke: var(--wire);
        stroke-width: 2;
        stroke-dasharray: 7 5;
    }

    circle {
        fill: var(--wire);
    }

    .wire-pill {
        position: fixed;
        z-index: 6;
        height: 2rem;
        padding: 0 0.875rem;
        border: 2px dashed var(--wire);
        border-radius: 99px;
        font-size: 0.8125rem;
        font-weight: 500;
        color: var(--wire);
        background-color: var(--color-base-100);
        cursor: pointer;
    }

    /* its right side is there */
    .wire-pill-right {
        transform: translateX(-100%);
    }

    .wire-pill:hover {
        background-color: var(--wire-soft);
    }
</style>
