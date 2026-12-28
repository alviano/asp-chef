<script module>
    // the logic of the operation is in ImageCapture.logic.ts
    import * as logic from "./ImageCapture.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, ButtonGroup, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount, tick} from "svelte";
    import html2canvas from "html2canvas";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let self = $state.raw();
    let output_png = $state.raw(null);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    async function store_image(notify_edit) {
        if (!self) return;

        const xpath = "preceding::*[contains(@class, 'ingredient-output')][1]";
        const output_div = document.evaluate(
            xpath,
            self,
            null,
            XPathResult.FIRST_ORDERED_NODE_TYPE,
            null
        ).singleNodeValue;

        if (!(output_div instanceof HTMLElement) || output_div.offsetHeight === 0) {
            Utils.snackbar('There is nothing to capture above this ingredient.', {color: 'warning'});
            return;
        }
        const canvas = await html2canvas(output_div);

        const crop_left = options.crop_left || 0;
        const crop_right = options.crop_right || 0;
        const crop_top = options.crop_top || 0;
        const crop_bottom = options.crop_bottom || 0;
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = canvas.width - crop_left - crop_right;
        cropCanvas.height = canvas.height - crop_top - crop_bottom;
        const ctx = cropCanvas.getContext('2d');
        ctx.drawImage(
            canvas,
            crop_left, crop_top, cropCanvas.width, cropCanvas.height,
            0, 0, cropCanvas.width, cropCanvas.height
        );

        output_png = cropCanvas.toDataURL('image/png').substring("data:image/png;base64,".length);

        if (notify_edit) {
            edit();
        }
    }

    function clear_image() {
        output_png = null;
        edit();
    }

    onMount(() => {
        Recipe.show_in_view(id, async (input, options) => {
            if (options.auto_output) {
                await Utils.delay(options.auto_output);
                await tick();
                await store_image(false);
            }
            return output_png;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<div bind:this={self}>
    <Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
        <InputGroup>
            <InputGroupText>Crop</InputGroupText>
            <Input type="number" placeholder="left" bind:value={options.crop_left} min="0" max="1000" onchange={edit} />
            <Input type="number" placeholder="right" bind:value={options.crop_right} min="0" max="1000" onchange={edit} />
            <Input type="number" placeholder="top" bind:value={options.crop_top} min="0" max="1000" onchange={edit} />
            <Input type="number" placeholder="bottom" bind:value={options.crop_bottom} min="0" max="1000" onchange={edit} />
        </InputGroup>
        <InputGroup>
            <InputGroupText>Output Predicate</InputGroupText>
            <Input type="text" placeholder="predicate" bind:value={options.output_predicate} onchange={edit} />
            <InputGroupText>Auto capture delay (ms)</InputGroupText>
            <Input type="number" placeholder="ms" bind:value={options.auto_output} min="0" max="10000" onchange={edit} />
        </InputGroup>
        {#snippet output()}
                <div >
                <ButtonGroup class="w-100">
                    <Button size="sm" color="primary" onclick={() => store_image(true)}>Store Image</Button>
                    <Button size="sm" color="secondary" outline disabled={options.auto_output !== 0 || !output_png} onclick={clear_image}>Clear Image</Button>
                </ButtonGroup>
            </div>
            {/snippet}
    </Operation>
</div>