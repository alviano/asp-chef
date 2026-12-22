<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";

    const operation = "Transitive Closure";
    export const default_extra_options = {
        input_predicate: Option('input_predicate', "Predicate representing the input relation", "predicate_name"),
        closure_predicate: Option('closure_predicate', "Predicate representing the transitive closure relation", "predicate_name"),
        encode_predicate: Option('__base64__', "Predicate to wrap the generated ASP program in", "predicate_name"),
    };

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        try {
            listeners.get(id)(input);
        } catch (error) { /* component not mounted, possibly because of headless mode */ }

        const content = Base64.encode(`
${options.closure_predicate}(X,Y) :- ${options.input_predicate}(X,Y).
${options.closure_predicate}(X,Z) :- ${options.closure_predicate}(X,Y); ${options.input_predicate}(Y,Z).
                `.trim());
        const encoded_content = `${options.encode_predicate}("${content}").`;
        const mapper = atom => atom.str + '.';
        const res = [];
        for (const part of input) {
            try {
                const program = part.map(mapper).join('\n') + encoded_content;
                const model = await Utils.search_model(program);
                res.push(Utils.parse_atoms(model));
            } catch (error) {
                Recipe.set_errors_at_index(index, error, res);
            }
        }
        return res;
    });
</script>

<script>
    import {Button, FormGroup, Icon, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let input_predicates = $state.raw([]);
    let show_predicate_list = $state.raw(false);

    function toggle_show_predicate_list() {
        show_predicate_list = !show_predicate_list;
    }

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        listeners.set(id, (input) => {
            input_predicates = Utils.predicates(input).filter(predicate => predicate !== 'CONSTANTS');
        });
    });

    onDestroy(() => {
        listeners.delete(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 10em;">Input predicate</InputGroupText>
        <Input type="text"
               bind:value={options.input_predicate}
               placeholder="input predicate"
               oninput={edit}
               data-testid="TransitiveClosure-input-predicate"
        />
        <Button onclick={() => toggle_show_predicate_list()}>
            <Icon name="list-ul" />
        </Button>
    </InputGroup>
    {#if show_predicate_list}
        <FormGroup class="p-3">
            {#each input_predicates as predicate}
                <Input type="radio"
                       bind:group={options.input_predicate}
                       value={predicate}
                       label={predicate}
                />
            {/each}
        </FormGroup>
    {/if}
    <InputGroup>
        <InputGroupText style="width: 10em;">Closure predicate</InputGroupText>
        <Input type="text"
               bind:value={options.closure_predicate}
               placeholder="closure predicate"
               oninput={edit}
               data-testid="TransitiveClosure-closure-predicate"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 10em;">Encode predicate</InputGroupText>
        <Input type="text"
               bind:value={options.encode_predicate}
               placeholder="encode predicate"
               oninput={edit}
               data-testid="TransitiveClosure-encode-predicate"
        />
    </InputGroup>
</Operation>
