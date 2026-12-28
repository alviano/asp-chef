import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {public_url_hack_md} from "$lib/core/helpers";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "HackMD";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate to wrap the fetched HackMD content in", "predicate_name"),
    url: Option('', "URL of the HackMD note to fetch content from", "string"),
};

export const HACK_MD_DOMAIN = consts.HACK_MD_DOMAIN;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (options.url === '') {
        return input;
    } else  if (!options.url.startsWith(`${HACK_MD_DOMAIN}/`)) {
        context.error(`Error: invalid URL, must point to ${HACK_MD_DOMAIN}. Forward input.`);
        return input;
    }

    let res = input;
    try {
        const url = public_url_hack_md(options.url);
        const response = await context.fetch(url, {
            cache: context.config.cache_policy,
        });
        if (!response.ok) {
            throw new Error(`${options.url} cannot be read (HTTP status ${response.status}): is the note public?`);
        }
        const text = await response.text();
        const content = Base64.encode(text);
        const encoded_content = `${options.predicate}("${content}")`;
        const atom = parse_atom(encoded_content);
        res = res.map(part => [...part, atom]);
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
