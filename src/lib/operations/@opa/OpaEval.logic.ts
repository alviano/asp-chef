import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import { Base64 } from 'js-base64';
import { Opa } from '$lib/operations/@opa/opa';

export const operation = '@opa/Opa Eval';
export const default_extra_options = {
    policy: Option('__policy__', "Predicate containing the Opa policy (a Base64-encoded string)", "predicate_name"),
    json: Option('__json__', "Predicate containing the JSON input (a Base64-encoded string)", "predicate_name"),
    policy_name: Option('policy', "Name of the policy to evaluate", "string"),
    idx: Option(1, "Index of the term containing the JSON input", "number"),
    key: Option('data', "Key to use for the JSON input in the Opa evaluation", "string"),
    allow: Option(false, "Whether to only return the 'allow' result", "boolean"),
    output_predicate: Option('__opa_eval__', "Predicate to use for the output", "predicate_name")
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];

    for (const part of input) {
        try {
            const { policy_name, idx, key, allow } = options;
            let { policy, json, output_predicate } = options;

            part.forEach((atom) => {
                if (atom.predicate === options.policy) {
                    policy = decode_content(atom);
                } else if (atom.predicate === options.json) {
                    if (isNaN(idx) || idx < 1) {
                        throw new Error('Index variable must be a number greater than or equal to 1');
                    }
                    json = Base64.decode(atom.terms[idx - 1].string);
                } else if (atom.predicate === options.output_predicate) {
                    output_predicate = atom.terms[0].string;
                }
            });

            if (!policy_name) {
                throw new Error('Policy name must be a non-empty string');
            }

            const accepted_inputs = await Opa.fetch(context, 'opa-eval/', {
                uuid: context.config.remote_uuid,
                policy,
                json,
                key,
                policy_name,
                allow
            });

            const encoded_output = parse_atom(
                `${output_predicate}("${Base64.encode(accepted_inputs['result'])}")`
            );
            res.push([encoded_output]);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
