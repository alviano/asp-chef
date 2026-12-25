import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atoms} from "$lib/core/atoms";
import {public_url_github, public_url_github_from_jsDelivr} from "$lib/core/helpers";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "List GitHub";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate to wrap each fetched GitHub file path in", "predicate_name"),
    url: Option('', "URL of the GitHub repository or directory to list files from", "string"),
    filter: Option('', "Regex filter for the file paths", "string"),
};

export const GITHUB_DOMAIN = consts.GITHUB_DOMAIN;
const CDN_JSDELIVER_DOMAIN = consts.CDN_JSDELIVER_DOMAIN;

/** The addresses of the files in a folder. */
async function fetch_files(context: OperationContext, url: string): Promise<string[]> {
    const errors = [];
    const request_options: RequestInit = {
        cache: context.config.cache_policy,
    };
    const github_api_token = context.config.github_api_token;
    if (github_api_token) {
        request_options.headers = {
            Authorization: `Bearer ${github_api_token}`
        };
    }
    let response = await context.fetch(public_url_github(url), request_options);
    const json = await response.json();
    if (response.status === 200) {
        return Array.from(json as {html_url: string}[]).map(entry => entry.html_url);
    }

    // second attempt via jsDelivr
    errors.push(json.message || json);
    // the list of a folder: its address must end with /
    response = await context.fetch(public_url_github(url, true).replace(/\/*$/, '/'), {
        cache: context.config.cache_policy,
    });
    if (response.status !== 200) {
        errors.push(`jsDelivr returned ${response.status}`);
        throw new Error(errors.join('\n'));
    }
    const text = await response.text();
    return text.split('\n')
        .map(line => line.trim())
        .filter(line => line.startsWith('<a rel="nofollow" href="'))
        .map(line => CDN_JSDELIVER_DOMAIN + line.substring(24).split('">')[0]);
}

async function fetch_urls(context: OperationContext, url: string, filter: string, predicate: string) {
    const files = (await context.remember(`list ${url}`, () => fetch_files(context, url)))
        .filter(url => url.match(new RegExp(filter, 'i')));
    const encoded_content = files.map(file => `${predicate}("${Base64.encode(file)}")`);
    return parse_atoms(encoded_content);
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (options.url === '') {
        return input;
    } else if (options.url !== "*" && !options.url.startsWith(`${GITHUB_DOMAIN}/`)) {
        context.error(`Error: invalid URL, must point to ${GITHUB_DOMAIN}. Forward input.`);
        return input;
    }

    let res = input;
    try {
        if (options.url === '*') {
            res = [];
            for (const part of input) {
                const new_part = [];
                res.push(new_part);
                for (const atom of part) {
                    if (atom.predicate === options.predicate) {
                        let url = decode_content(atom);
                        if (url.startsWith(consts.CDN_JSDELIVER_DOMAIN)) {
                            url = public_url_github_from_jsDelivr(url);
                        }
                        if (url.startsWith(`${GITHUB_DOMAIN}/`)) {
                            new_part.push(...await fetch_urls(context, url, options.filter, options.predicate));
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
            const atoms = await fetch_urls(context, options.url, options.filter, options.predicate);
            res = res.map(part => [...part, ...atoms]);
        }
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
