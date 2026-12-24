import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "Parse CSV";
export const default_extra_options = {
    decode_predicate: Option('__base64__', "Predicate containing the Base64-encoded CSV content to parse", "predicate_name"),
    echo_encoded_content: Option(false, "Include the original encoded atom in the output", "boolean"),
    separator: Option('TAB', "Separator for the CSV content (TAB, SPACE, or custom)", "string"),
    output_predicate: Option('__cell__', "Predicate to use for the generated cell facts", "predicate_name"),
};

// xlsx is large: loaded when the operation first runs, not when the app starts
let XLSX;
async function load_xlsx() {
    XLSX ??= (await import("xlsx")).default;
}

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

// a number, possibly a percentage (xlsx reads 50% as 0.5)
const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?%?$/;

// Numbers written as numbers (or percentages) are mapped to integers or real("...") (50% is real("0.5")); anything
// else is a string as written (xlsx also reads booleans, errors like #N/A, and dates, which would be turned into
// serial numbers).
function cell2term(value) {
    const text = value.t === 's' ? value.v : (value.w ?? String(value.v));
    if (value.t === 'n' && NUMBER.test(text.trim())) {
        return Number.isInteger(value.v) ? value.v : `real("${value.v}")`;
    }
    return '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n') + '"';
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await load_xlsx();
    const mapper = atom => atom.str + '.';
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const program = part.map(atom => {
                 if (atom.predicate === options.decode_predicate) {
                    const content = Base64.decode(atom.terms[0].string);
                    return csv2facts(content, options) + (options.echo_encoded_content ? '\n' + mapper(atom) : '');
                }
                return mapper(atom);
            }).join('\n');
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
