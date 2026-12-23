import {Option, type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Restore";
export const default_extra_options = {
    store: Option('', "Name of the storage to restore models from", "string"),
    echo: Option(false, "Include the current input models in the output (concatenated)", "boolean"),
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    try {
        let restored = context.store.get(options.store);
        return options.echo ?
            input.flatMap(part => restored.map(restored_part => [...part, ...restored_part])) :
            restored;
    } catch (error) {
        context.error(error, []);
        return [];
    }
}
