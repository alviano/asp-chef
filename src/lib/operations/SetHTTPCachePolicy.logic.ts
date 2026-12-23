import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {BROWSER_CACHE_POLICY_VALUES} from "$lib/core/helpers";

export const values = BROWSER_CACHE_POLICY_VALUES;

export const operation = "Set HTTP Cache Policy";
export const default_extra_options = {
    value: Option<RequestCache>('default', "The browser cache policy for HTTP requests (e.g., default, no-store, reload)", Object.keys(values).join('|')),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    context.config.cache_policy = options.value;
    return input;
}

export const uncachable = true;
