<script lang="ts">
    // Under an editor or a result: drag it to choose the height (or the arrows; double click for the usual height).
    import {ui} from "$lib/state.svelte";

    interface Props {
        height: number;
        usual: number;
        min?: number;
        readonly?: boolean;     // the ingredient is
        onedit: () => void;     // called once, when the height is chosen
    }

    let {height = $bindable(), usual, min = 40, readonly = false, onedit}: Props = $props();

    const STEP = 20;
    let start = $state.raw<{y: number, height: number} | undefined>(undefined);

    function choose(value: number) {
        value = Math.max(min, Math.round(value));
        if (value !== height) {
            height = value;
            onedit();
        }
    }

    function press(event: PointerEvent & {currentTarget: HTMLElement}) {
        if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId);
            start = {y: event.clientY, height: Number(height) || usual};
        }
    }

    function move(event: PointerEvent) {
        if (start) {
            height = Math.max(min, Math.round(start.height + event.clientY - start.y));
        }
    }

    function release() {
        if (start && height !== start.height) {
            onedit();
        }
        start = undefined;
    }

    function cancel() {
        if (start) {
            height = start.height;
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
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            event.stopPropagation();
            choose((Number(height) || usual) + (event.key === 'ArrowDown' ? STEP : -STEP));
        }
    }
</script>

<svelte:window onkeydowncapture={escape} />

{#if !readonly && !ui.readonly_ingredients}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a separator that moves is a control) -->
    <div class={['height-grip', start && 'height-grip-active']} role="separator" aria-orientation="horizontal" aria-label="Height"
         aria-valuenow={Number(height) || usual} aria-valuemin={min} tabindex="0"
         title="Drag to change the height (double click: {usual})" data-testid="HeightGrip"
         onpointerdown={press} onpointermove={move} onpointerup={release} onpointercancel={cancel}
         ondblclick={() => choose(usual)} onkeydown={keydown}></div>
{/if}
