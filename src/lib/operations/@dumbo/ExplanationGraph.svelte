<script module>
    // the logic of the operation is in ExplanationGraph.logic.ts
    import * as logic from "./ExplanationGraph.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";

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
        <InputGroupText style="width: 8em;">Program</InputGroupText>
        <Input type="text"
               bind:value={options.program_predicate}
               placeholder="program predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Answer set</InputGroupText>
        <Input type="text"
               bind:value={options.answer_set_predicate}
               placeholder="answer set predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Herbrand base</InputGroupText>
        <Input type="text"
               bind:value={options.herbrand_base_predicate}
               placeholder="Herbrand base predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">Query</InputGroupText>
        <Input type="text"
               bind:value={options.query_predicate}
               placeholder="query predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">PUS Program</InputGroupText>
        <Input type="text"
               bind:value={options.pus_predicate}
               placeholder="PUS Program predicate"
               oninput={edit}
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 8em;">URL (result)</InputGroupText>
        <Input type="text"
               bind:value={options.url_predicate}
               placeholder="URL predicate"
               oninput={edit}
        />
        <Button outline={!options.as_forest} onclick={() => { options.as_forest = !options.as_forest; edit(); }}>
            As Forest
        </Button>
    </InputGroup>
</Operation>
