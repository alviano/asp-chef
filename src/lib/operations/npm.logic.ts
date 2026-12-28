import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "npm";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate to wrap the fetched npm content in (Base64)", "predicate_name"),
    url: Option('', "URL of the npm package on jsDelivr", "string"),
};

export const CDN_JSDELIVER_DOMAIN = consts.CDN_JSDELIVER_DOMAIN;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (options.url === '') {
        return input;
    } else if (!options.url.startsWith(`${CDN_JSDELIVER_DOMAIN}/`)) {
        context.error(`Error: invalid URL, must point to ${CDN_JSDELIVER_DOMAIN}. Forward input.`);
        return input;
    }

    let res = input;
    try {
        const response = await context.fetch(options.url);
        if (!response.ok) {
            throw new Error(`${options.url} cannot be read (HTTP status ${response.status})`);
        }
        const text = await response.text();
        const content = Base64.encode(text);
        const atom = parse_atom(`${options.predicate}("${content}")`);
        res = res.map(part => [...part, atom]);
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
