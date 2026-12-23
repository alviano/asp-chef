import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {public_url_github_from_jsDelivr} from "$lib/core/helpers";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "GitHub";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate to wrap the fetched GitHub content in", "predicate_name"),
    url: Option('', "URL of the GitHub file to fetch content from", "string"),
};

export const GITHUB_DOMAIN = consts.GITHUB_DOMAIN;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (options.url === '') {
        return input;
    } else if (options.url !== "*" && !options.url.startsWith(`${GITHUB_DOMAIN}/`)) {
        context.error(`Error: invalid URL, must point to ${GITHUB_DOMAIN}. Forward input.`);
        return input;
    }

    let res = input;
    try {
        if (options.url === "*") {
            res = [];
            for (const part of input) {
                const new_part = [];
                res.push(new_part);
                for (const atom of part) {
                    if (atom.predicate === options.predicate) {
                        let url = Base64.decode(atom.terms[0].string);
                        if (url.startsWith(consts.CDN_JSDELIVER_DOMAIN)) {
                            url = public_url_github_from_jsDelivr(url);
                        }
                        if (url.startsWith(`${GITHUB_DOMAIN}/`)) {
                            new_part.push(await context.fetch_github_content(url, options.predicate));
                        } else {
                            context.error(`Error: invalid URL, must point to ${GITHUB_DOMAIN}. Forward input.`);
                            return input;
                        }
                    } else {
                        new_part.push(atom);
                    }
                }
            }
        } else {
            const atom = await context.fetch_github_content(options.url, options.predicate);
            res = input.map(part => [...part, atom]);
        }
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
