import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "List npm";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate to wrap each fetched npm file path in", "predicate_name"),
    url: Option('', "URL of the npm package on jsDelivr to list files from", "string"),
    filter: Option('', "Regex filter for the file paths", "string"),
};

export const CDN_JSDELIVER_DOMAIN = consts.CDN_JSDELIVER_DOMAIN;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (options.url === '') {
        return input;
    } else  if (!options.url.startsWith(`${CDN_JSDELIVER_DOMAIN}/`)) {
        context.error(`Error: invalid URL, must point to ${CDN_JSDELIVER_DOMAIN}. Forward input.`);
        return input;
    }

    let res = input;
    try {
        const response = await context.fetch(options.url, {
            cache: context.config.cache_policy,
        });
        if (!response.ok) {
            throw new Error(`${options.url} cannot be read (HTTP status ${response.status})`);
        }
        const text = await response.text();
        const files = text.split('\n')
            .map(line => line.trim())
            .filter(line => line.startsWith('<a rel="nofollow" href="'))
            .map(line => CDN_JSDELIVER_DOMAIN + line.substring(24).split('">')[0])
            .filter(url => url.match(new RegExp(options.filter, 'i')));
        const encoded_content = files.map(file => `${options.predicate}("${Base64.encode(file)}")`);
        const atoms = parse_atoms(encoded_content);
        res = res.map(part => [...part, ...atoms]);
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
