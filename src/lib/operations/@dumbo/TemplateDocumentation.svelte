<script module>
    // the logic of the operation is in TemplateDocumentation.logic.ts
    import * as logic from "./TemplateDocumentation.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Base64} from "js-base64";
    import {Dumbo} from "$lib/operations/@dumbo/dumbo";
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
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

    let templates = $state.raw([]);
    let localCustomTemplates = $state(new Map());

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(async () => {
        if (id !== undefined) {
            try {
                templates = await Dumbo.fetch_core_templates(Recipe.operation_context(index, id));
            } catch (error) {
                Utils.snackbar(`Cannot fetch core templates from the server: ${error.message}`, {color: 'error'});
            }
        }

        Recipe.show_in_view(id, async (input, options) => {
            if (!output_div) {
                return;
            }
            const program = options.custom_template_input_predicate ?
                input.flatMap(part =>
                    part.filter(atom => atom.predicate === options.custom_template_input_predicate))
                        .map(atom => Base64.decode(atom.terms[0].str)
                    ) : [];
            try {
                localCustomTemplates = new Map();
                if (program.length > 0) {
                    const response = await Dumbo.fetch(Recipe.operation_context(index, id), 'template/parse-custom-template/', { program: program.join('\n') });
                    for (const [name, template] of Object.entries(response)) {
                        const predicates = template.predicates.map(pred => `\`${pred}\``).join(', ');
                        template.documentation = `__Predicates:__ ${predicates}\n\n` + template.documentation.replaceAll('\n', '\n\n').replaceAll('\\n', '\n');
                        localCustomTemplates.set(name, template);
                    }
                    localCustomTemplates = new Map(localCustomTemplates);
                }
            }
            catch (error) {
                Recipe.set_errors_at_index(index, error);
            }
            await tick();
            Array.from(output_div.getElementsByTagName('pre')).forEach(Utils.add_copy_button);
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 10em;">Templates Library</InputGroupText>
        <Input type="text"
               bind:value={options.custom_template_input_predicate}
               placeholder="predicate"
               oninput={edit}
        />
        <InputGroupText>Height</InputGroupText>
        <Input type="number"
               bind:value={options.height}
               min="20"
               step="20"
               style="max-width: 5em;"
               oninput={edit}
        />
        <Button outline={!options.show_rules} onclick={() => { options.show_rules = !options.show_rules; edit(); }}>Show Rules</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Output predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="predicate"
               oninput={edit}
        />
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
            {#each templates.filter(template => template.match(new RegExp(options.filter, 'i'))) as template, item_index (item_index)}
                <div style="margin: 0.5em">
                    <h2>{template}</h2>
                    {@html Utils.render_markdown(Dumbo.core_template_documentation(template))}
                    {#if options.show_rules}
                        <h4>Template Rules</h4>
                        {@html Utils.render_markdown('```asp\n' + Dumbo.core_template_program(template) + '\n```')}
                    {/if}
                </div>
                <hr />
            {/each}
            {#if localCustomTemplates.size > 0}
                <h1>Custom Templates</h1>
                {#each Array.from(localCustomTemplates.entries()) as [key, template] (key)}
                    <div style="margin: 0.5em">
                        <h3>{key}</h3>
                        {@html Utils.render_markdown(template.documentation)}
                        {#if options.show_rules}
                            <h4>Template Rules</h4>
                            {@html Utils.render_markdown('```asp\n' + template.program + '\n```')}
                        {/if}
                    </div>
                    <hr />
                {/each}
            {/if}
        </div>
    {/snippet}
</Operation>
