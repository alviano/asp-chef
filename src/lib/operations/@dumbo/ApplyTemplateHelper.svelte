<script module>
    // the logic of the operation is in ApplyTemplateHelper.logic.ts
    import * as logic from "./ApplyTemplateHelper.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const pack_apply_template = logic.pack_apply_template;
</script>

<script>
    import {Base64} from "js-base64";
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {
        Button,
        Icon,
        Input,
        InputGroup,
        InputGroupText
    } from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {Dumbo} from "$lib/operations/@dumbo/dumbo.js";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let templates = $state.raw([]);
    const doc = '';
    let predicate_mapping = $state([]);
    let localCustomTemplates = $state(new Map());

    function change_predicate_mapping(index, value) {
        predicate_mapping[index][1] = value;
        edit();
    }

    function edit() {
        options.predicate_mapping = $state.snapshot(predicate_mapping);
        Recipe.edit_operation(id, index, options);
    }

    async function add_predicates_of_template(template) {
        let predicates = [];

        if (Dumbo.is_core_template(template)) {
            predicates = Dumbo.core_template_predicates(template);
        } else if (localCustomTemplates.has(template)) {
            predicates = localCustomTemplates.get(template).predicates;
        } else {
            Recipe.set_errors_at_index(index,"Predicate mapping not found");
        }
        const newMappings = predicates
                .filter(p => !predicate_mapping.some(([existing]) => existing === p))
                .map(p => [p, '']);

        predicate_mapping = [...predicate_mapping, ...newMappings];
        edit();
    }

    async function remove_predicates_not_in_template(template) {
        let predicates = [];

        if (Dumbo.is_core_template(template)) {
            predicates = Dumbo.core_template_predicates(template);
        } else if (localCustomTemplates.has(template)) {
            predicates = localCustomTemplates.get(template).predicates;
        } else {
            Recipe.set_errors_at_index(index,"Predicate mapping not found");
        }
        predicate_mapping = predicate_mapping.filter(([pred]) => predicates.includes(pred));
        predicate_mapping = [...predicate_mapping];
        edit();
    }

    onMount(async () => {
        if (id !== undefined) {
            try {
                templates = await Dumbo.fetch_core_templates(Recipe.operation_context(index, id));
            } catch (error) {
                Utils.snackbar(`Cannot fetch core templates from the server: ${error.message}`, {color: 'error'});
            }
        }

        if (options) {
            predicate_mapping = options.predicate_mapping;
        }

        Recipe.show_in_view(id, async (input, options) => {
            let program = "";
            for (const part of input) {
                part.forEach(atom => {
                    if (atom.predicate === options.custom_template_input_predicate) {
                        program += Base64.decode(atom.terms[0].str);
                    }
                });
            }
            try {
                localCustomTemplates = new Map();
                if (program !== "") {
                    const response = await Dumbo.fetch(Recipe.operation_context(index, id), 'template/parse-custom-template/', { program });

                    for (const [name, template] of Object.entries(response)) {
                        const predicates = template.predicates.map(pred => `\`${pred}\``).join(', ');
                        template.documentation = `__Predicates:__ ${predicates}\n\n` + template.documentation.replaceAll('\n', '\n\n').replaceAll('\\n', '\n');
                        localCustomTemplates.set(name, template);
                    }
                    localCustomTemplates = new Map(localCustomTemplates);
                }
            }
            catch (error) {
                Recipe.set_errors_at_index(index,error);
            }
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} operation={operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet description()}
        <div >
            {@html Utils.render_markdown(doc)}
        </div>
    {/snippet}
    <InputGroup>
        <InputGroupText style="width: 10em;">Templates Library</InputGroupText>
        <Input type="text"
               bind:value={options.custom_template_input_predicate}
               placeholder="predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Output Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.output_predicate} oninput={edit} data-testid="ApplyTemplate-output_predicate" />
    </InputGroup>
    <InputGroup>
        <Input type="search"
               id="doc-search"
               bind:value={options.filter}
               placeholder="Filter templates..."
               autocomplete="off"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup class="overflow-auto pt-1" style="max-height: 10em">
        {#each templates.filter(template => template.match(new RegExp(options.filter, 'i'))) as template, item_index (item_index)}
             <InputGroup class="ps-2">
                 <Input type="radio" bind:group={options.template_name} value={template} label={template} onchange={() => add_predicates_of_template(options.template_name)} />
             </InputGroup>
        {/each}
        {#if localCustomTemplates.size > 0}
            {#each Array.from(localCustomTemplates.keys()) as key (key)}
                <InputGroup class="ps-2">
                    <Input type="radio" bind:group={options.template_name} value={key} label={key} onchange={() => add_predicates_of_template(options.template_name)} />
                </InputGroup>
            {/each}
        {/if}
    </InputGroup>
    <InputGroup>
        <Input type="text" aria-label="Section" value="Predicate mapping" disabled={true} />
        <Button onclick={(event) => { event.preventDefault(); remove_predicates_not_in_template(options.template_name); }}>
            <Icon name="trash" class="me-2" />
            Remove predicates not in the template
        </Button>
    </InputGroup>
    <InputGroup>
        {#each predicate_mapping as [predicate, new_name], index (index)}
            <InputGroup>
                <InputGroupText></InputGroupText>
                <Input aria-label="Predicate" value={predicate} disabled={true} />
                <Input type="text"
                       value={new_name}
                       placeholder="A new predicate name"
                       oninput={(event) => change_predicate_mapping(index, event.target.value)}
                       data-testid="new_name"
                       invalid={new_name && !Utils.is_valid_predicate(new_name)}
                />
            </InputGroup>
        {/each}
    </InputGroup>
    {#snippet output()}
        <div >
            {#if options.template_name}
                <div style="margin: 0.5em">
                    <h2>{options.template_name}</h2>
                    {#if Dumbo.is_core_template(options.template_name)}
                        {@html Utils.render_markdown(Dumbo.core_template_documentation(options.template_name))}
                    {:else if localCustomTemplates.has(options.template_name)}
                        {@html Utils.render_markdown(localCustomTemplates.get(options.template_name).documentation)}
                    {:else}
                        <em>No documentation available for this template.</em>
                    {/if}
                    <hr />
                    <pre class="position-relative p-2"><div class="position-absolute top-0 end-0" style="z-index: 1;"><button class="btn btn-secondary btn-sm" onclick={() => navigator.clipboard.writeText(pack_apply_template(options.template_name, options.predicate_mapping))} aria-label="copy"><i class="bi-clipboard-plus"></i></button></div><code>{pack_apply_template(options.template_name, options.predicate_mapping)}</code></pre>
                </div>
            {/if}
        </div>
    {/snippet}
</Operation>