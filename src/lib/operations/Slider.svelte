<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    const operation = "Slider";
    export const default_extra_options = {
        output_predicate: Option('__slider__', "Predicate to wrap the slider value in", "predicate_name"),
        value: Option(1, "The current value of the slider", "number"),
        min: Option(1, "The minimum value of the slider. If a predicate name is provided, its first term is used.", "number|predicate_name"),
        max: Option(10, "The maximum value of the slider. If a predicate name is provided, its first term is used.", "number|predicate_name"),
        label: Option("", "The label to display for the slider", "string"),
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            listeners.get(id)(input);
        } catch (error) { /* component not mounted, possibly because of headless mode */ }
        return input.map(part => [...part, Utils.parse_atom(`${options.output_predicate}(${options.value})`)]);
    });
</script>

<script>
    import {Button, Icon, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Tooltip} from "dumbo-svelte";
    import {readonly_ingredients} from "$lib/stores";

    let {
        id,
        options,
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let readonly = $derived((options && options.readonly) || $readonly_ingredients);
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
        listeners.set(id, (input) => {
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
        listeners.delete(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 10em;">Label</InputGroupText>
        <Input type="text"
               bind:value={options.label}
               placeholder="Your custom label here"
               oninput={edit}
               data-testid="Slider-label"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Minimum value</InputGroupText>
        <Input type="text"
               bind:value={options.min}
               placeholder="min"
               oninput={edit}
               data-testid="Slider-min"
        />
        <InputGroupText style="width: 5em;"><code class="text-end w-100">{min}</code></InputGroupText>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Maximum value</InputGroupText>
        <Input type="text"
               bind:value={options.max}
               placeholder="max"
               oninput={edit}
               data-testid="Slider-max"
        />
        <InputGroupText style="width: 5em;"><code class="text-end w-100">{max}</code></InputGroupText>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Output predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="output predicate"
               oninput={edit}
               data-testid="Slider-output-predicate"
        />
        <InputGroupText style="width: 5em;"><code class="text-end w-100">{options.value}</code></InputGroupText>
    </InputGroup>
    {#snippet output()}
        <div >
            {#if readonly && options.label}
                <InputGroup>
                    <Input readonly="true" value={options.label} />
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
                <Tooltip value="{options.value} (range {min}..{max})" placement="top">
                    <Input type="range"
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
