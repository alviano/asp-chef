<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import XLSX from "xlsx";
    import {Base64} from "js-base64";
    import {consts} from "$lib/consts";

    const operation = "Parse CSV";
    export const default_extra_options = {
        decode_predicate: Option('__base64__', "Predicate containing the Base64-encoded CSV content to parse", "predicate_name"),
        echo_encoded_content: Option(false, "Include the original encoded atom in the output", "boolean"),
        separator: Option('TAB', "Separator for the CSV content (TAB, SPACE, or custom)", "string"),
        output_predicate: Option('__cell__', "Predicate to use for the generated cell facts", "predicate_name"),
    };

    function csv2facts(content, options) {
        let separator = options.separator;
        if (separator === 'TAB') {
            separator = '\t';
        } else if (separator === 'SPACE') {
            separator = ' ';
        } else if (separator === 'COMMA') {
            separator = ',';
        } else if (separator === '') {
            separator = consts.SYMBOLS.MODELS_SEPARATOR;
            content = content.split('\n').map(line => line.split('').join(separator)).join('\n');
        }

        const csv = XLSX.read(content, {
            type: "string",
            FS: separator,
            dense: true,
        });
        const data = csv.Sheets[csv.SheetNames[0]]["!data"];
        return data.map((row_data, row) => {
            return row_data.map((value, col) => {
                return `${options.output_predicate}(${row + 1},${col + 1},${cell2term(value)}).`;
            }).join('\n');
        }).join('\n');
    }

    const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

    // Numbers written as numbers are mapped to integers or real("..."); anything else is a string as written
    // (xlsx also reads booleans, errors like #N/A, and dates, which would be turned into serial numbers).
    function cell2term(value) {
        const text = value.t === 's' ? value.v : (value.w ?? String(value.v));
        if (value.t === 'n' && NUMBER.test(text.trim())) {
            return Number.isInteger(value.v) ? value.v : `real("${value.v}")`;
        }
        return '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n') + '"';
    }

    Recipe.register_operation_type(operation, async (input, options, index) => {
        const mapper = atom => atom.str + '.';
        const res = [];
        for (const part of input) {
            try {
                const program = part.map(atom => {
                     if (atom.predicate === options.decode_predicate) {
                        const content = Base64.decode(atom.terms[0].string);
                        return csv2facts(content, options) + (options.echo_encoded_content ? '\n' + mapper(atom) : '');
                    }
                    return mapper(atom);
                }).join('\n');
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
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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
        <InputGroupText>Decode</InputGroupText>
        <Input type="text"
               bind:value={options.decode_predicate}
               placeholder="decode predicate"
               oninput={edit}
               data-testid="ParseCSV-decode-predicate"
        />
        <Button outline={!options.echo_encoded_content} onclick={() => { options.echo_encoded_content = !options.echo_encoded_content; edit(); }}>Echo</Button>
        <InputGroupText>Separator</InputGroupText>
        <Input type="text"
               bind:value={options.separator}
               placeholder="TAB|SPACE|char"
               oninput={edit}
               data-testid="ParseCSV-separator"
        />
    </InputGroup>
    <InputGroup>
        <InputGroupText>Output predicate</InputGroupText>
        <Input type="text"
               bind:value={options.output_predicate}
               placeholder="predicate"
               oninput={edit}
               data-testid="ParseCSV-output-predicate"
        />
    </InputGroup>
</Operation>
