<script module>
    // the logic of the operation is in Slider.logic.ts
    import * as logic from "./Slider.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Icon, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import Options from "$lib/Options.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Tooltip} from "dumbo-svelte";
    import {ui} from "$lib/state.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let readonly = $derived((options && options.readonly) || ui.readonly_ingredients);
    let min = $state.raw(-999_999);
    let max = $state.raw(999_999);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function start() {
        if (options.value > min) {
            options.value = min;
            edit();
        }
    }

    function prev() {
        if (options.value > min) {
            options.value -= 1;
            edit();
        }
    }

    function next() {
        if (options.value < max) {
            options.value += 1;
            edit();
        }
    }

    function end() {
        if (options.value < max) {
            options.value = max;
            edit();
        }
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            if (isNaN(options.min)) {
                min = Math.min(...input.flatMap(part => part.filter(atom => atom.predicate === options.min).map(atom => atom.terms[0].number)));
            } else {
                min = options.min;
            }
            if (isNaN(options.max)) {
                max = Math.max(...input.flatMap(part => part.filter(atom => atom.predicate === options.max).map(atom => atom.terms[0].number)));
            } else {
                max = options.max;
            }
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });

    const fields = $derived([
        {key: 'label', label: 'Label', help: "Shown beside the slider on a page", placeholder: 'Your custom label here', testid: 'Slider-label'},
        {key: 'min', label: 'Minimum', help: `A number, or the predicate that contains it (now ${min})`, placeholder: 'min', testid: 'Slider-min'},
        {key: 'max', label: 'Maximum', help: `A number, or the predicate that contains it (now ${max})`, placeholder: 'max', testid: 'Slider-max'},
        {key: 'output_predicate', label: 'Predicate for the value', help: "Wraps the chosen value in the output", placeholder: 'output predicate', testid: 'Slider-output-predicate'},
    ]);
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit} />
    {#snippet output()}
        <div >
            {#if readonly && options.label}
                <InputGroup>
                    <Input readonly value={options.label} />
                    <Button size="sm" title="Start" disabled={options.value <= min} onclick={() => start()}>
                        <Icon name="skip-start" />
                    </Button>
                    <Button size="sm" title="Previous" disabled={options.value <= min} onclick={() => prev()}>
                        <Icon name="arrow-left" />
                    </Button>
                    <InputGroupText class="float-end"><code>{options.value} in range {min}..{max}</code></InputGroupText>
                    <Button size="sm" title="Next" disabled={options.value >= max} onclick={() => next()}>
                        <Icon name="arrow-right" />
                    </Button>
                    <Button size="sm" title="End" disabled={options.value >= max} onclick={() => end()}>
                        <Icon name="skip-end" />
                    </Button>
                </InputGroup>
            {/if}
            <div class="m-3">
                <Tooltip value="{options.value} (range {min}..{max})" placement="top" class="d-block">
                    <Input type="range" aria-label={options.label || 'Value'}
                           min={min}
                           max={max}
                           bind:value={options.value}
                           oninput={edit}
                           />
                    <Input type="number" class="d-test" bind:value={options.value} data-testid="Slider-value" />
                </Tooltip>
            </div>
        </div>
    {/snippet}
</Operation>
