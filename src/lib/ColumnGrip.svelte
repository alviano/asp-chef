<script lang="ts">
    // On the border of a column at the side: drag it to choose the width (or the arrows; double click for the usual width).
    interface Props {
        name: string;
        width: number;      // % of the page
        usual: number;
        min: number;
        max: number;
        side: 'left' | 'right';     // of the page, where the column is
    }

    let {name, width = $bindable(), usual, min, max, side}: Props = $props();

    const direction = $derived(side === 'left' ? 1 : -1);
    let start = $state.raw<{x: number, width: number} | undefined>(undefined);

    function choose(value: number) {
        width = Math.round(Math.max(min, Math.min(max, value)) * 10) / 10;
    }

    function press(event: PointerEvent & {currentTarget: HTMLElement}) {
        if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId);
            start = {x: event.clientX, width};
        }
    }

    function move(event: PointerEvent & {currentTarget: HTMLElement}) {
        if (start && event.clientX !== start.x) {
            choose(start.width + direction * (event.clientX - start.x) / event.currentTarget.parentElement.clientWidth * 100);
        }
    }

    function cancel() {
        if (start) {
            width = start.width;
        }
        start = undefined;
    }

    // wherever the focus is
    function escape(event: KeyboardEvent) {
        if (event.key === 'Escape' && start) {
            event.stopPropagation();
            cancel();
        }
    }

    function keydown(event: KeyboardEvent) {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            event.stopPropagation();    // elsewhere, they show and hide the columns
            choose(width + direction * (event.key === 'ArrowRight' ? 1 : -1));
        }
    }
</script>

<svelte:window onkeydowncapture={escape} />

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a separator that moves is a control) -->
<div class={['column-grip d-print-none', start && 'column-grip-active']} role="separator" aria-orientation="vertical" aria-label="Width of {name}"
     aria-valuenow={Math.round(width)} aria-valuemin={min} aria-valuemax={Math.round(max)} tabindex="0"
     title="Drag to change the width (double click: {usual}%)" data-testid="ColumnGrip-{side}"
     onpointerdown={press} onpointermove={move} onpointerup={() => { start = undefined; }} onpointercancel={cancel}
     ondblclick={() => choose(usual)} onkeydown={keydown}></div>
