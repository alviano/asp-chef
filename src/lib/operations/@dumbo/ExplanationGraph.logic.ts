import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {Base64} from "js-base64";

export const operation = "@dumbo/Explanation Graph";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the program (Base64 JSON)", "predicate_name"),
    answer_set_predicate: Option('__answer_set__', "Predicate containing the answer set atoms", "predicate_name"),
    herbrand_base_predicate: Option('__herbrand_base__', "Predicate containing the Herbrand Base", "predicate_name"),
    query_predicate: Option('__query__', "Predicate containing the query atom", "predicate_name"),
    pus_predicate: Option('', "Predicate containing the PUS atoms (optional)", "predicate_name"),
    as_forest: Option(false, "Generate graph as a forest (multiple trees)", "boolean"),
    url_predicate: Option('__url__', "Predicate to wrap the generated graph URL in", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    const res = [];
    for (const part of input) {
        try {
            const input_part = [];
            const program = [];
            const answer_set = [];
            const herbrand_base = [];
            const query = [];
            part.forEach(atom => {
                if (atom.predicate === options.program_predicate) {
                    program.push(Base64.decode(atom.terms[0].string));
                } else if (atom.predicate === options.answer_set_predicate) {
                    answer_set.push(atom.terms[0].str);
                } else if (atom.predicate === options.herbrand_base_predicate) {
                    herbrand_base.push(Base64.decode(atom.terms[0].string));
                } else if (atom.predicate === options.query_predicate) {
                    query.push(atom.terms[0].str);
                }
                input_part.push(atom);
            });
            const json = await Dumbo.fetch(context, "explanation-graph/", {
                program: program.join('\n'),
                answer_set,
                herbrand_base: herbrand_base.join('\n'),
                query,
                as_forest: !!options.as_forest,
                collect_pus_program: !!options.pus_predicate,
            });
             input_part.push(Dumbo.encode_program(json.url, options.url_predicate));
             json.pus_program.forEach((program, index) => {
                 input_part.push(Dumbo.encode_program(program, options.pus_predicate, `${index},`));
             });
            res.push(input_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
