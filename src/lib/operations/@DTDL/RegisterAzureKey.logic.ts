import {type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = '@DTDL/Register Azure Key';
export const default_extra_options = {};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    return input;
}
