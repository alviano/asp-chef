import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "@deprecated/Confetti";
export const default_extra_options = {
    height: Option(200, "Height of the configuration editor", "number"),
    config_predicate: Option('__confetti__', "Predicate to trigger confetti with (JSON terms)", "predicate_name"),
    echo: Option(false, "Include the original atom in the output", "boolean"),
    config: Option(`{
  "particleCount": 100,
  "spread": 70,
  "origin": { "y": 0.6 }
}`, "Default confetti configuration (JSON)", "string"),
};

let confetti = null;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (confetti === null) {
        try {
            const {confetti: the_confetti} = (await import("https://cdn.jsdelivr.net/npm/tsparticles-confetti@2.12.0/tsparticles.confetti.bundle.min.js/+esm"));
            confetti = the_confetti;
        } catch (error) {
            console.error(error);
            return input;
        }
    }

    const res = [];
    const config = options.config;
    try {
        input.forEach(part => {
            const model = [];
            part.forEach(atom => {
                if (options.config_predicate && atom.predicate === options.config_predicate) {
                    confetti(JSON.parse(Base64.decode(atom.terms[0].string)));
                    if (!options.echo) {
                        return;
                    }
                }
                model.push(atom);
            })
            res.push(model);
        });
        if (config) {
            confetti(JSON.parse(config));
        }
    } catch (error) {
        context.error("Error: " + error, res);
    }
    return res;
}
