import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "Generate CSV";
export const default_extra_options = {
    input_predicate: Option('__cell__', "Predicate containing the cell facts (row, col, value)", "predicate_name"),
    echo_input: Option(false, "Include the original input in the output", "boolean"),
    separator: Option('TAB', "Separator for the CSV content (TAB, COMMA, SPACE, or custom)", "string"),
    encode_predicate: Option('__base64__', "Predicate to wrap the generated CSV content in", "predicate_name"),
};

// xlsx is large: loaded when the operation first runs, not when the app starts
let XLSX;
async function load_xlsx() {
    XLSX ??= (await import("xlsx")).default;
}

function facts2csv(aoa, options) {
    let separator = options.separator;
    if (separator === 'TAB') {
        separator = '\t';
    } else if (separator === 'SPACE') {
        separator = ' ';
    } else if (separator === 'COMMA') {
        separator = ',';
    } else if (separator === '') {
        separator = consts.SYMBOLS.MODELS_SEPARATOR;
    }

    const the_aoa = [];
    aoa.forEach((value, key) => {
        while (the_aoa.length < key[0]) {
            the_aoa.push(['']);
        }
        while (the_aoa[key[0] - 1].length < key[1]) {
            the_aoa[key[0] - 1].push('');
        }
        the_aoa[key[0] - 1][key[1] - 1] = value;
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(the_aoa));

    const res = XLSX.write(workbook, {
        type: 'string',
        bookType: 'csv',
        FS: separator,
    });
    return separator === consts.SYMBOLS.MODELS_SEPARATOR ? res.replaceAll(separator, '') : res;
}

// Numbers are texts for xlsx, that would round them and write 2.0 as 2. Decimals given as real("1.5"), as in version 1
// and by @expr, are written as numbers.
function term2text(term) {
    if (term.functor === 'real' && term.terms.length === 1 && term.terms[0].string !== undefined) {
        return term.terms[0].string;
    }
    return term.string ?? term.str;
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
            const aoa = new Map();
            const program = part.map(atom => {
                 if (atom.predicate === options.input_predicate) {
                    const terms = atom.terms;
                    if (terms.length !== 3) {
                        throw Error('Error: expecting 3 arguments, found ' + terms.length);
                    }
                    if (![terms[0], terms[1]].every(term => Number.isInteger(term.number) && term.number > 0)) {
                        throw Error(`Error: rows and columns must be integers from 1, found ${atom.str}`);
                    }
                    aoa.set([atom.terms[0].number, atom.terms[1].number], term2text(atom.terms[2]));
                    return options.echo_input ? mapper(atom) : '';
                }
                return mapper(atom);
            }).join('\n') + '\n' + `${options.encode_predicate}("${Base64.encode(facts2csv(aoa, options))}").`;
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
