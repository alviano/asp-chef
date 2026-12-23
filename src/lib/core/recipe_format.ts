// The format of recipe links (no UI): what follows `#` in a link of ASP Chef.
//
//   https://asp-chef.alviano.net/#<recipe>!                  a recipe (with its input)
//   https://asp-chef.alviano.net/open#<input>;<recipe>!      a recipe, with an input replacing its own (also /headless)
//   https://asp-chef.alviano.net/s/<path>[#[<input>;]<user>/<repo>]   a short link, stored on GitHub
//
// <recipe> and <input> are `compress`ed JSON objects. The same format as dumbo-svelte's compress (pako, Base64).
import { deflate, inflate } from 'pako';
import { Base64 } from 'js-base64';
import { consts } from '$lib/consts';
import { fetch_github, split_with_limit } from '$lib/core/helpers';

/** JSON to a compact Base64 string. */
export function compress(object: unknown): string {
    const json = JSON.stringify(object);
    const encoded = Base64.encode(json);
    return Base64.fromUint8Array(deflate(encoded));
}

/** The inverse of `compress`. */
export function uncompress(base64data: string): any {
    const encoded = inflate(Base64.toUint8Array(base64data));
    // the deflated data is the ASCII text of a Base64 string
    return JSON.parse(Base64.decode(new TextDecoder().decode(encoded)));
}

export interface Ingredient {
    id: string;
    operation: string;
    options: any;
}

export interface RecipeData {
    recipe: Ingredient[];
    /** The input: text, models separated by the models separator (unless `encode_input`). */
    input: string;
    encode_input: boolean;
    decode_output: boolean;
}

/**
 * Version of the format of recipes, saved in links (`version`). Links without a version are version 0 (before
 * versions were introduced): they keep working, through the migrations.
 */
export const RECIPE_FORMAT_VERSION = 1;

/**
 * `MIGRATIONS[n]` turns the JSON of a recipe of version n into version n + 1 (e.g., renaming an operation or an
 * option, or giving an old default to a new option, so that old links keep their behavior). Append a migration and
 * increment RECIPE_FORMAT_VERSION when a change would alter what an old link does; never change a published one.
 */
export const MIGRATIONS: ((json: any) => any)[] = [
    // 0 → 1: the version is recorded, nothing else changes
    (json) => json,
];

/** The JSON of a recipe, migrated to the current version. */
export function migrate_recipe_json(json: any, migrations = MIGRATIONS): any {
    const version = json.version ?? 0;
    // the value is not echoed in the messages: it comes from the link, so it could be anything (e.g. HTML meant to
    // be injected into a page that shows the error). Only after this check is `version` known to be a safe integer.
    if (!Number.isInteger(version) || version < 0) {
        throw new Error('Invalid version of the recipe (it must be a non-negative integer)');
    }
    if (version > migrations.length) {
        throw new Error(`This recipe needs a newer ASP Chef (its format is ahead of version ${migrations.length})`);
    }
    for (let from = version; from < migrations.length; from++) {
        json = migrations[from](json);
    }
    return {...json, version: migrations.length};
}

/** The JSON of a recipe to its serialization (`<recipe>!`), with the current version. */
export function encode_recipe_json(json: Record<string, unknown>): string {
    return compress({version: RECIPE_FORMAT_VERSION, ...json}) + '!';
}

/** A serialized recipe (`<recipe>!`, possibly URI-encoded) to its JSON, migrated to the current version. */
export function decode_recipe_json(serialized_data: string): any {
    serialized_data = decodeURI(serialized_data);
    if (!serialized_data.endsWith('!')) {
        throw Error('Cannot deserialize. Incomplete string. Must terminate with a bang!');
    }
    const json = migrate_recipe_json(uncompress(serialized_data.slice(0, -1)));
    if (json.recipe !== undefined && !Array.isArray(json.recipe)) {
        throw new Error('Invalid recipe (its ingredients must be a list)');
    }
    return {...json, recipe: json.recipe ?? []};
}

/** A serialized recipe (`<recipe>!`, possibly URI-encoded) to its data. */
export function decode_recipe(serialized_data: string): RecipeData {
    const json = decode_recipe_json(serialized_data);
    return {
        recipe: json.recipe || [],
        input: json.encode_input ? json.input : (json.input ? json.input.join(consts.SYMBOLS.MODELS_SEPARATOR) : ''),
        encode_input: json.encode_input || false,
        decode_output: json.decode_output || false,
    };
}

/** The part of a link after `#`: `<recipe>!`, or `<input>;<recipe>!` (as in /open and /headless). */
export function decode_recipe_hash(hash: string): RecipeData {
    if (hash.startsWith('#')) {
        hash = hash.slice(1);
    }
    const separator = hash.indexOf(';');
    if (separator === -1) {
        return decode_recipe(hash);
    }
    const replacement = hash.slice(0, separator);
    const data = decode_recipe(hash.slice(separator + 1));
    data.input = replacement ? uncompress(replacement).input : '';
    return data;
}

export interface ShortLinkEnvironment {
    fetch: typeof fetch;
    github_api_token?: string | null;
}

/**
 * The link stored for a short link (`/s/<path>`), as `<domain>/#<recipe>!` or `<domain>/open#<input>;<recipe>!`;
 * other links are returned unchanged.
 */
export async function expand_short_link(recipe_url: string, env: ShortLinkEnvironment, domain = consts.DOMAIN): Promise<string> {
    const the_recipe_url = new URL(recipe_url);
    const parts = split_with_limit(the_recipe_url.pathname, "/", 3);
    if (parts.length !== 3 || parts[1] !== "s") {
        return recipe_url;
    }
    const path = decodeURIComponent(parts[2]).replace(/\+/g, ' ');

    let input = null;
    let user_repo = `${consts.SHORT_LINKS_DEFAULT_USERNAME}/${consts.SHORT_LINKS_DEFAULT_REPOSITORY}`;
    let hash = the_recipe_url.hash;
    if (hash) {
        hash = hash.substring(1);
        const input__user_repo = split_with_limit(hash, ";", 2);
        if (input__user_repo.length === 2) {
            input = input__user_repo[0];
            user_repo = input__user_repo[1] || user_repo;
        } else {
            user_repo = hash;
        }
    }

    const url = `${consts.GITHUB_API_DOMAIN}/repos/${user_repo}/contents/${path}.url`;
    const headers: Record<string, string> = {
        Accept: "application/vnd.github.raw+json",
    };
    if (env.github_api_token) {
        headers["Authorization"] = `Bearer ${env.github_api_token}`;
    }
    const response = await fetch_github(env, url, {headers});
    if (response.status !== 200) {
        // the url embeds the user/repo from the link: it is not echoed, as the error may be shown in a page
        throw new Error(`Cannot load the short link (GitHub returned ${response.status})` +
            (env.github_api_token ? "\nIs the GitHub token valid?" :
                [403, 429].includes(response.status) ? "\nToo many requests from your network: try again in one hour, or set a GitHub token" : ""));
    }
    const contentType = response.headers.get("content-type") || '';
    let content;
    if (contentType.startsWith("application/json")) {
        const json = await response.json();
        content = Base64.decode(json.content);
    } else {
        content = await response.text();
    }
    const expanded_url = new URL(content);
    if (input) {
        return `${domain}/open#${input};${expanded_url.hash.substring(1)}`;
    } else {
        return `${domain}/${expanded_url.hash}`;
    }
}

/** The recipe of a link of ASP Chef (also a short link: fetched from GitHub). */
export async function decode_recipe_url(recipe_url: string, env: ShortLinkEnvironment): Promise<RecipeData> {
    const url = new URL(await expand_short_link(recipe_url, env, 'https://short.link'));
    if (!url.hash) {
        throw new Error('Not a recipe link: nothing after #');
    }
    return decode_recipe_hash(url.hash);
}
