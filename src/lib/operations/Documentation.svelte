<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Base64} from "js-base64";
    import {Utils} from "$lib/utils";

    const operation = "Documentation";
    export const default_extra_options = {
        height: Option(500, "Height of the container", "number"),
        filter: Option("", "Regex filter for predicates", "string"),
        output_predicate: Option("", "Predicate to wrap the documentation in (optional)", "predicate_name"),
        html: Option(false, "Interpret documentation as HTML", "boolean"),
        show_schema: Option(false, "Show schema documentation", "boolean"),
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            await listeners.get(id)(input, options);
        } catch (error) { /* component not mounted, possibly because of headless mode */ }

        if (!options.output_predicate) {
            return input;
        }

        const new_atoms = [];
        for (let operation of Recipe.operations(options.filter)) {
            const doc = await Recipe.operation_doc(operation, false, !options.html, options.show_schema);
            const content = Base64.encode(
                options.html ? `<h2>${operation}</h2>\n${doc}` : `## ${operation}\n\n${doc}`
            );
            const encoded_content = `${options.output_predicate}("${content}")`;
            new_atoms.push(Utils.parse_atom(encoded_content));
        }
        return input.map(part => [...part, ...new_atoms]);
    });
</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount, tick} from "svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let output_div = $state.raw();

    let operations = $state.raw([]);
    let docs = $state.raw([]);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        listeners.set(id, async (input, options) => {
            if (!output_div) {
                return;
            }
            const the_operations = Recipe.operations(options.filter);
            docs = await Promise.all(the_operations.map(operation => Recipe.operation_doc(operation, false, false, options.show_schema)));
            operations = the_operations;
            await tick();
            Array.from(output_div.getElementsByTagName('pre')).forEach(Utils.add_copy_button);
        });
    });

    onDestroy(() => {
        listeners.set(id, null);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Height</InputGroupText>
        <Input type="number"
               bind:value={options.height}
               min="20"
               step="20"
               style="max-width: 5em;"
               oninput={edit}
        />
        <Button outline={!options.show_schema} onclick={() => { options.show_schema = !options.show_schema; edit(); }}>Schema</Button>
        <InputGroupText>Output predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="predicate"
               oninput={edit}
        />
        <Button outline={!options.html} onclick={() => { options.html = !options.html; edit(); }}>HTML</Button>
    </InputGroup>
    <InputGroup>
        <Input type="search"
               id="doc-search"
               bind:value={options.filter}
               placeholder="Filter operations..."
               autocomplete="off"
               oninput={edit}
        />
    </InputGroup>
    {#snippet output()}
        <div  style="height: {options.height}px; overflow-y: auto" data-testid="Documentation-content" bind:this={output_div}>
            {#each operations as operation, index}
                <div style="margin: 0.5em">
                    <h2>{operation}</h2>
                    {@html docs[index]}
                </div>
                <hr />
            {/each}
        </div>
    {/snippet}
</Operation>
