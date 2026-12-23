import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Output Encoded Content";
export const default_extra_options = {
    height: Option(200, "Height of the output container", "number"),
    predicate: Option('__base64__', "Predicate containing the Base64-encoded content to display", "predicate_name"),
    echo: Option(false, "Include the original encoded atom in the output", "boolean"),
    readable_names: Option(true, "Rewrite opaque compiler variables to short display names (SDL ASP/MiniZinc)", "boolean"),
    minizinc: Option(false, "Use MiniZinc naming rules when Readable is on", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo ? input : input.map(model => model.filter(atom => atom.predicate !== options.predicate));
}
