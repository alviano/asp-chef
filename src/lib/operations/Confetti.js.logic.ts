import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {parse_relaxed_json} from "$lib/core/helpers";
import {Base64} from "js-base64";

export const operation = "Confetti.js";
export const default_extra_options = {
    predicate: Option("__confetti__", "Predicate containing the confetti configuration (a Base64-encoded JSON)", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in configuration", "boolean"),
    echo: Option(false, "Include configuration in output", "boolean"),
};

let confetti = null;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const index = context.index;

    if (confetti === null) {
        try {
            const {confetti: the_confetti} = (await import("https://cdn.jsdelivr.net/npm/tsparticles-confetti@2.12.0/tsparticles.confetti.bundle.min.js/+esm"));
            confetti = the_confetti;
        } catch (error) {
            console.error(error);
            return input;
        }
    }

    for (const model of input) {
        for (const atom of model.filter(atom => atom.predicate === options.predicate)) {
            if (atom.terms.length !== 1) {
                context.notify(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index}. ${operation}`);
                continue;
            }
            const content = Base64.decode(atom.terms[0].string);
            const expanded_content = await context.expand_mustache_queries(model, content, options.multistage);
            const configuration = await parse_relaxed_json(expanded_content);
            await confetti(configuration);
        }
    }
    return options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));
}
