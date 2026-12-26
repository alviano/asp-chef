import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atoms, error_of} from "$lib/core/atoms";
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

// a number, possibly a percentage: sign, digits before and after the point, exponent, %
const NUMBER = /^([-+]?)(?=\.?\d)(\d*)(?:\.(\d*))?(?:[eE]([-+]?\d{1,3}))?(%?)$/;
const MAX_DECIMALS = 30;    // of clingo 6 with decimals.patch

// The number of clingo that is written in the text, with all its digits (they would be lost in a number of Javascript).
// It is a decimal if there are digits after the point, or for the exponent or the percentage, also if its value is an integer:
// 341.0 is 341.0, 100% is 1.0. Undefined if the text is not a number.
export function text2number(text: string): string | undefined {
    const match = NUMBER.exec(text.trim());
    if (match === null) {
        return undefined;
    }
    const [, sign, before, after = '', exponent = '0', percentage] = match;
    let digits = BigInt(before + after);
    let decimals = after.length - Number(exponent) + (percentage ? 2 : 0);      // the number is digits / 10^decimals
    if (decimals < 0) {
        digits *= 10n ** BigInt(-decimals);
        decimals = 0;
    }
    if (decimals > MAX_DECIMALS) {
        const unit = 10n ** BigInt(decimals - MAX_DECIMALS);
        digits = (digits + unit / 2n) / unit;       // half away from zero, as @round
        decimals = MAX_DECIMALS;
    }
    const all = digits.toString().padStart(decimals + 1, '0');
    const integer = all.slice(0, all.length - decimals);
    const fraction = all.slice(all.length - decimals).replace(/0+$/, '');
    const is_decimal = after !== '' || percentage !== '' || decimals > 0;
    return (sign === '-' && digits !== 0n ? '-' : '') + integer + (is_decimal ? '.' + (fraction || '0') : '');
}

// Anything that is not written as a number is a string as written (xlsx also reads booleans, errors like #N/A, and
// dates, which would be turned into serial numbers).
function cell2term(value) {
    const text = value.t === 's' ? value.v : (value.w ?? String(value.v));
    return (value.t === 'n' ? text2number(text) : undefined) ??
        '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n') + '"';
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
                    const content = decode_content(atom);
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
