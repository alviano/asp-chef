import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Restore";
export const default_extra_options = {
    store: Option('', "Name of the storage to restore models from", "string"),
    echo: Option(false, "Include the current input models in the output (each output model is the union of an input model and a restored model)", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    try {
        const restored = context.store.get(options.store);
        if (restored === undefined) {
            throw new Error("The models are not stored: the ingredient Store must run before this one.");
        }
        return options.echo ?
            input.flatMap(part => restored.map(restored_part => [...part, ...restored_part])) :
            restored;
    } catch (error) {
        const res: Model[] = [];
        context.error(error, res);
        return res;
    }
}
