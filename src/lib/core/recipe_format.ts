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
import { fetch_github, type GitHubEnvironment, split_with_limit } from '$lib/core/helpers';

/** JSON to a compact Base64 string. */
export function compress(object: unknown): string {
    const json = JSON.stringify(object);
    const encoded = Base64.encode(json);
    return Base64.fromUint8Array(deflate(encoded));
}

/** The inverse of `compress`. */
export function uncompress(base64data: string): unknown {
    const encoded = inflate(Base64.toUint8Array(base64data));
    // the deflated data is the ASCII text of a Base64 string
    return JSON.parse(Base64.decode(new TextDecoder().decode(encoded)));
}

export interface Ingredient {
    id: string;
    operation: string;
    /** The common options (apply, stop, show...) and those of the operation (see `Options` in core/operation).
     * `on_error: 'continue'`: errors do not stop the recipe, which goes on without the models that failed. */
    options: Record<string, unknown>;
}

/** A JSON object whose content is not known (yet): links come from anyone. */
export type JSONObject = Record<string, unknown>;

/** The JSON of a recipe, checked (see `check_recipe_json`); also the options of the page, as `show_help`. */
export interface RecipeJSON extends JSONObject {
    recipe: Ingredient[];
    /** Text if `encode_input`, otherwise the list of the models. */
    input?: string | string[];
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
export const RECIPE_FORMAT_VERSION = 2;

/**
 * `MIGRATIONS[n]` turns the JSON of a recipe of version n into version n + 1 (e.g., renaming an operation or an
 * option, or giving an old default to a new option, so that old links keep their behavior). Append a migration and
 * increment RECIPE_FORMAT_VERSION when a change would alter what an old link does; never change a published one.
 */
export const MIGRATIONS: ((json: JSONObject) => JSONObject)[] = [
    // 0 → 1: the version is recorded, nothing else changes
    (json) => json,
    // 1 → 2: in the site, recipes of version 1 open with the app as it was before 2.0 (see core/versions)
    (json) => json,
];

/** Operations that changed name without a new version of the format: links of any version may have the old names. */
const RENAMED_OPERATIONS: Record<string, string> = {
    'ApexCharts': '@deprecated/Apex Charts',
    '@deprecated/ApexCharts': '@deprecated/Apex Charts',
    '@preview/SurveyJS': 'SurveyJS',
};

function with_current_names(recipe: Ingredient[]): Ingredient[] {
    return recipe.map(ingredient => Object.hasOwn(RENAMED_OPERATIONS, ingredient.operation) ?
        {...ingredient, operation: RENAMED_OPERATIONS[ingredient.operation]} : ingredient);
}

function is_object(value: unknown): value is JSONObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Refuse a recipe that would break the page after opening it. As above, messages do not echo what is in the link.
 * Unknown operations and missing options of an operation are accepted: the recipe opens, and the ingredient can be fixed.
 */
function check_recipe_json(json: JSONObject): RecipeJSON {
    const recipe = json.recipe === undefined ? [] : json.recipe;
    if (!Array.isArray(recipe)) {
        throw new Error('Invalid recipe (its ingredients must be a list)');
    }
    recipe.forEach((ingredient: unknown, index) => {
        if (!is_object(ingredient) || typeof ingredient.operation !== 'string' || !is_object(ingredient.options)) {
            throw new Error(`Invalid recipe (ingredient #${index + 1} must have an operation and its options)`);
        }
    });
    // no input: missing or empty
    if (json.input && (json.encode_input ? typeof json.input !== 'string' : !Array.isArray(json.input))) {
        throw new Error(`Invalid recipe (its input must be ${json.encode_input ? 'text' : 'a list of models'})`);
    }
    return {...json, recipe: with_current_names(recipe)} as RecipeJSON;
}

/** The input in the JSON of a recipe, as text. */
export function input_of(json: RecipeJSON): string {
    return Array.isArray(json.input) ? json.input.join(consts.SYMBOLS.MODELS_SEPARATOR) : json.input || '';
}

/** The JSON of a recipe, migrated to the current version. */
export function migrate_recipe_json(json: unknown, migrations = MIGRATIONS): JSONObject {
    if (!is_object(json)) {
        throw new Error('Invalid recipe (it must be an object)');
    }
    const version = json.version ?? 0;
    // the value is not echoed in the messages: it comes from the link, so it could be anything (e.g. HTML meant to
    // be injected into a page that shows the error). Only after this check is `version` known to be a safe integer.
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
        throw new Error('Invalid version of the recipe (it must be a non-negative integer)');
    }
    if (version > migrations.length) {
        throw new Error(`This recipe needs a newer ASP Chef (its format is ahead of version ${migrations.length})`);
    }
    let migrated: JSONObject = json;
    for (let from = version; from < migrations.length; from++) {
        migrated = migrations[from](migrated);
    }
    return {...migrated, version: migrations.length};
}

/** The JSON of a recipe to its serialization (`<recipe>!`), with the current version. */
export function encode_recipe_json(json: JSONObject): string {
    return compress({version: RECIPE_FORMAT_VERSION, ...json}) + '!';
}

/** A serialized recipe (`<recipe>!`, possibly URI-encoded) to its JSON, migrated to the current version. */
export function decode_recipe_json(serialized_data: string): RecipeJSON {
    serialized_data = decodeURI(serialized_data);
    if (!serialized_data.endsWith('!')) {
        throw Error('Cannot deserialize. Incomplete string. Must terminate with a bang!');
    }
    return check_recipe_json(migrate_recipe_json(uncompress(serialized_data.slice(0, -1))));
}

/** A serialized recipe (`<recipe>!`, possibly URI-encoded) to its data. */
export function decode_recipe(serialized_data: string): RecipeData {
    const json = decode_recipe_json(serialized_data);
    return {
        recipe: json.recipe,
        input: input_of(json),
        encode_input: Boolean(json.encode_input),
        decode_output: Boolean(json.decode_output),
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
    const input = replacement ? (uncompress(replacement) as JSONObject | null)?.input : '';
    if (typeof input !== 'string') {
        throw new Error('Invalid input in the link (it must be text)');
    }
    data.input = input;
    return data;
}

export interface ShortLinkEnvironment extends GitHubEnvironment {
    fetch: typeof fetch;
}

/** The text of a file sent by GitHub (raw, or in JSON). */
async function file_text(response: Response): Promise<string> {
    const content_type = response.headers.get("content-type") || '';
    return content_type.startsWith("application/json") ? Base64.decode((await response.json()).content) : response.text();
}

/** The version of the recipe in a link (0 before versions were introduced), undefined if the link is broken. */
function version_of_link(link: string): number | undefined {
    try {
        const recipe = decodeURI(new URL(link).hash).replace(/^#/, '').split(';').pop()!.replace(/!$/, '');
        const json = uncompress(recipe) as JSONObject | null;
        const version = Number(json?.version ?? 0);
        return json && Number.isInteger(version) ? version : undefined;
    } catch {
        return undefined;       // reported when it is opened
    }
}

/**
 * The link stored for a short link (`/s/<path>`), as `<domain>/#<recipe>!` or `<domain>/open#<input>;<recipe>!`;
 * other links are returned unchanged. It is in the file `<path>.url` of the repository; if that is for a newer version of
 * the app, `v1/<path>.url` (the version of this app) is used, when there is one. Not beside it: recipes list folders.
 */
export async function expand_short_link(recipe_url: string, env: ShortLinkEnvironment, domain = consts.DOMAIN): Promise<string> {
    const the_recipe_url = new URL(recipe_url);
    const [, version_asked, short_path] = /^(?:\/v([1-9]\d*))?\/s\/(.*)$/.exec(the_recipe_url.pathname) ?? [];
    if (short_path === undefined) {
        return recipe_url;
    }
    const version = Math.min(Number(version_asked ?? RECIPE_FORMAT_VERSION), RECIPE_FORMAT_VERSION);    // /v1/s/<path>: 1
    const path = decodeURIComponent(short_path).replace(/\+/g, ' ');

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

    const folder = `${consts.GITHUB_API_DOMAIN}/repos/${user_repo}/contents`;
    const headers: Record<string, string> = {
        Accept: "application/vnd.github.raw+json",
    };
    let token = env.github_api_token;
    const response = await fetch_github({...env, ask_github_token: env.ask_github_token && (async (url, limit_reached) => {
        token = await env.ask_github_token(url, limit_reached);
        return token;
    })}, `${folder}/${path}.url`, {headers});
    if (response.status !== 200) {
        // the url embeds the user/repo from the link: it is not echoed, as the error may be shown in a page
        throw new Error(`Cannot load the short link (GitHub returned ${response.status})` +
            (env.github_api_token ? "\nIs the GitHub token valid?" :
                [403, 429].includes(response.status) ? "\nToo many requests from your network: try again in one hour, or set a GitHub token" : ""));
    }
    let expanded_url = new URL(await file_text(response));
    if ((version_of_link(expanded_url.href) ?? 0) > version) {
        // the link was updated with a newer version of the app: its author may have kept the one for this version. It is
        // asked only now: most links have no other file, and GitHub limits the requests
        try {
            // often missing: not a reason to ask for the token
            const kept = await fetch_github({fetch: env.fetch, github_api_token: token}, `${folder}/v${version}/${path}.url`, {headers});
            if (kept.status === 200) {
                expanded_url = new URL(await file_text(kept));
            }
        } catch {
            // not reachable: the link as it is now, whose version is reported
        }
    }
    if (input) {
        return `${domain}/open#${input};${expanded_url.hash.substring(1)}`;
    } else {
        return `${domain}/${expanded_url.hash}`;
    }
}

/**
 * Write `link` in the file `<path>.url` of a repository, so that `/s/<path>` opens it. If it replaces the link of an older
 * version, that one is kept for the app of its version (`v1/<path>.url`, see `expand_short_link`): written before, so that
 * nothing is lost if GitHub refuses. A link does not replace the one of a newer version: it is saved for the app of its
 * version. Returns the file where it is, and the one with the link kept, if any.
 */
export async function save_short_link(link: string, path: string, user_repo: string, env: ShortLinkEnvironment): Promise<{file: string, version?: number, kept?: string}> {
    if (/^\/*v\d+\//.test(path)) {
        throw new Error(`The folder ${path.replace(/^\/*/, '').split('/')[0]} is reserved to the links of that version, which ASP Chef writes by itself: use another path`);
    }
    const headers = { Authorization: `Bearer ${env.github_api_token}` };
    const address = (file: string) => `${consts.GITHUB_API_DOMAIN}/repos/${user_repo}/contents/${file}`;
    const read = async (file: string): Promise<{sha?: string, content?: string}> => {
        const response = await env.fetch(address(file), {headers, cache: 'no-store'});
        return response.status === 200 ? response.json() : {};      // a new file; other problems are found when writing
    };
    const write = async (file: string, text: string, message: string, sha?: string) => {
        const response = await env.fetch(address(file), {
            method: 'PUT',
            headers,
            body: JSON.stringify({
                message,
                committer: {name: 'ASP Chef', email: 'asp-chef@example.com'},
                content: Base64.encode(text),
                sha,
            }),
        });
        if (response.status !== 200 && response.status !== 201) {
            throw new Error('Failed to write on GitHub');
        }
    };

    const file = `${path}.url`;
    const {sha, content} = await read(file);
    const old_link = content ? Base64.decode(content) : '';
    const app_of = (version: number) => Math.max(version, 1);       // version 0 opens with the app of version 1
    const old_version = version_of_link(old_link), new_version = version_of_link(link);
    if (old_version === undefined || new_version === undefined || app_of(old_version) === app_of(new_version)) {
        await write(file, link, 'short link', sha);
        return {file};
    }
    const version = app_of(Math.min(old_version, new_version));
    const file_of_version = `v${version}/${file}`;
    const {sha: sha_of_version} = await read(file_of_version);
    if (new_version < old_version) {
        await write(file_of_version, link, `short link for version ${version}`, sha_of_version);
        return {file: file_of_version, version};
    }
    await write(file_of_version, old_link, `short link: version ${version} kept`, sha_of_version);
    await write(file, link, 'short link', sha);
    return {file, kept: file_of_version};
}

/** The recipe of a link of ASP Chef (also a short link: fetched from GitHub). */
export async function decode_recipe_url(recipe_url: string, env: ShortLinkEnvironment): Promise<RecipeData> {
    const url = new URL(await expand_short_link(recipe_url, env, 'https://short.link'));
    if (!url.hash) {
        throw new Error('Not a recipe link: nothing after #');
    }
    return decode_recipe_hash(url.hash);
}
