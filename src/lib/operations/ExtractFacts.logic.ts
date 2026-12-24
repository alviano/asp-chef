import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import { Base64 } from "js-base64";

export const operation = "Extract Facts";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate containing the Base64-encoded string to extract facts from", "predicate_name"),
    echo: Option(false, "Include the original atom in the output", "boolean"),
    block_process: Option(false, "Stop processing if an error occurs", "boolean"),
    raise_error: Option(false, "Report errors during extraction", "boolean"),
};

const regex = /\b[_']*[a-z][A-Za-z0-9'_]*\s*\([^)]*\)/g;

function handle_error(context, error, raise_error, index, res) {
    if (raise_error) {
        context.error(error, res);
    } else {
        context.notify(`Error at index ${index}: ${error}`, { color: 'error' })
    }
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const index = context.index;

    const res = [];
    for (const part of input) {
        try {
            const res_part = [];
            part.forEach(atom => {
                if (atom.predicate === options.predicate) {
                    if (options.echo) {
                        res_part.push(atom);
                    }

                    const text = Base64.decode(atom.terms[0].string);
                    const matches = text.match(regex);
                    if (matches) {
                        matches.forEach(m => {
                            if (options.block_process) {
                                res_part.push(parse_atom(m))
                            } else {
                                try {
                                    res_part.push(parse_atom(m))
                                } catch (error) {
                                    handle_error(context, error, options.raise_error, index, res);
                                }
                            }
                        });
                    }
                } else {
                    res_part.push(atom);
                }
            });
            res.push(res_part);
        } catch (error) {
            handle_error(context, error, options.raise_error, index, res);
        }
    }
    return res;
}
