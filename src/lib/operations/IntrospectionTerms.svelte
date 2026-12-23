<script module>
    // the logic of the operation is in IntrospectionTerms.logic.ts
    import * as logic from "./IntrospectionTerms.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";

  let {
    id,
    options = $bindable(),
    index,
    add_to_recipe,
    keybinding
  } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 10em;">Encode predicate</InputGroupText>
        <Input type="text"
               bind:value={options.encode_predicate}
               placeholder="encode predicate"
               oninput={edit}
               data-testid="IntrospectionTerms-encode-predicate"
        />
    </InputGroup>
    {#each ['error(details)', 'error_message(error)', 'functor(term)', 'arity(term)', 'argument(term, index)'].sort() as term}
        <InputGroup>
            <InputGroupText style="width: 10em;">@{term.split('(')[0]}</InputGroupText>
            <Input type="text"
                   bind:value={options.at_terms[term.split('(')[0]]}
                   placeholder="function"
                   oninput={edit}
                   data-testid="IntrospectionTerms-{term.split('(')[0]}"
            />
        </InputGroup>
    {/each}
</Operation>
