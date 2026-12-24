<script lang="ts">
    // Where the recipe stops, if that place is out of view: a button at the top or at the bottom of the recipe that goes there.
    import {Icon} from "$lib/ui";

    let {index}: {index: number} = $props();   // of the ingredient that stops the recipe

    let pill: HTMLElement | undefined = $state();
    let position: {left: number, top: number, above: boolean} | undefined = $state.raw();

    // the first one: the recipe does not go on to the others
    const line = () => document.querySelector('[data-testid="RecipePanel-stop"]');

    function place() {
        const column = document.getElementById('recipe_panel_column')?.getBoundingClientRect();
        const target = line()?.getBoundingClientRect();
        if (!column || !target || (target.bottom > column.top + 8 && target.top < column.bottom - 8)) {
            position = undefined;
            return;
        }
        const above = target.bottom <= column.top + 8;
        const left = column.left + column.width / 2;
        let top = above ? column.top + 8 : column.bottom - 44;
        // in a narrow window, next to the button of the interceptor there is no room
        const other = document.querySelector('[data-testid="Interceptor-go"]')?.getBoundingClientRect();
        if (other && pill && Math.abs(other.top - top) < 8 && other.right + 8 > left - pill.offsetWidth / 2) {
            top += above ? 40 : -40;
        }
        if (position?.left !== left || position.top !== top || position.above !== above) {
            position = {left, top, above};
        }
    }

    // before each frame, as in InterceptorWire
    $effect(() => {
        let frame = requestAnimationFrame(function follow() {
            place();
            frame = requestAnimationFrame(follow);
        });
        return () => cancelAnimationFrame(frame);
    });
</script>

{#if position}
    <button type="button" class="stop-pill d-print-none" style="left: {position.left}px; top: {position.top}px;" bind:this={pill}
            onclick={() => line()?.scrollIntoView({behavior: 'smooth', block: 'center'})} data-testid="RecipePanel-stop-go">
        <Icon name={position.above ? 'arrow-up' : 'arrow-down'} />
        Recipe stops at #{index + 1}
    </button>
{/if}

<style>
    .stop-pill {
        position: fixed;
        z-index: 6;
        height: 2rem;
        padding: 0 0.875rem;
        transform: translateX(-50%);
        border: 2px solid var(--color-base-content);
        border-radius: 99px;
        font-size: 0.8125rem;
        font-weight: 500;
        white-space: nowrap;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
        cursor: pointer;
    }

    .stop-pill:hover {
        background-color: var(--color-base-200);
    }
</style>
