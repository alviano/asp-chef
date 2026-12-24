<script lang="ts">
    // The dashed line from "Find an operation" (or the operation under the pointer) to the Interceptor of the recipe, in the
    // space between the columns: it never goes over the ingredients. If the Interceptor is out of view, it ends in a button.
    import {describe_place} from "$lib/insertion";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Icon} from "$lib/ui";

    let {index}: {index: number} = $props();

    const SPACE = 6;        // of the vertical part, from the left of the recipe (its ingredients start at 12)
    const RADIUS = 8;       // of the corners

    let path = $state('');
    let start = $state.raw({x: 0, y: 0});
    let last = '';          // what is shown
    // where the line of the interceptor is, if out of view
    let out_of_view: {left: number, top: number, above: boolean} | undefined = $state.raw();

    const line = () => document.querySelector('[data-testid="Interceptor"]');

    function place() {
        const column = document.getElementById('recipe_panel_column')?.getBoundingClientRect();
        const target = line()?.getBoundingClientRect();
        const list = document.querySelector('.operations-column');
        const operation = ui.hovered_operation && list?.querySelector(`[data-operation="${CSS.escape(ui.hovered_operation)}"]`);
        const source = (operation || document.getElementById('OperationsDetail-search'))?.getBoundingClientRect();
        if (!column || !target || !source) {
            path = last = '';
            out_of_view = undefined;
            return;
        }
        const x = column.left + SPACE;
        const from = {x: source.right, y: source.top + source.height / 2};
        const y = target.top + target.height / 2;
        const above = y < column.top + 8, below = y > column.bottom - 8;
        const pill = above || below ? {left: x, top: above ? column.top + 8 : column.bottom - 44, above} : undefined;
        const end = {x: pill ? pill.left + 12 : target.left, y: pill ? pill.top + 16 : y};
        const down = Math.sign(end.y - from.y);
        const r = Math.min(RADIUS, Math.abs(end.y - from.y) / 2, end.x - x);
        const new_path = `M${from.x} ${from.y} H${x - r} Q${x} ${from.y} ${x} ${from.y + r * down} V${end.y - r * down}`
            + ` Q${x} ${end.y} ${x + r} ${end.y} H${end.x}`;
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
    <svg class="interceptor-wire d-print-none" aria-hidden="true" data-testid="InterceptorWire">
        <path d={path} />
        <circle cx={start.x} cy={start.y} r="4" />
    </svg>
{/if}
{#if out_of_view}
    <button type="button" class="interceptor-pill d-print-none" style="left: {out_of_view.left}px; top: {out_of_view.top}px;"
            onclick={() => line()?.scrollIntoView({behavior: 'smooth', block: 'center'})} data-testid="Interceptor-go">
        <Icon name={out_of_view.above ? 'arrow-up' : 'arrow-down'} />
        New ingredients go {describe_place($recipe, index)}
    </button>
{/if}

<style>
    .interceptor-wire {
        position: fixed;
        inset: 0;
        z-index: 4;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
    }

    path {
        fill: none;
        stroke: var(--color-warning);
        stroke-width: 2;
        stroke-dasharray: 7 5;
    }

    circle {
        fill: var(--color-warning);
    }

    .interceptor-pill {
        position: fixed;
        z-index: 6;
        height: 2rem;
        padding: 0 0.875rem;
        border: 2px dashed var(--color-warning);
        border-radius: 99px;
        font-size: 0.8125rem;
        font-weight: 500;
        color: var(--color-warning);
        background-color: var(--color-base-100);
        cursor: pointer;
    }

    .interceptor-pill:hover {
        background-color: var(--color-warning-soft);
    }
</style>
