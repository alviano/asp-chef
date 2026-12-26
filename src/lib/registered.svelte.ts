// Updates of the registered JavaScript operations. Their code comes from the web, and it reads the models of the recipes:
// the saved copy is used until the user accepts another one. Used by RegisteredUpdates.svelte.
import {Recipe, type RegisteredJavascript} from "$lib/recipe";
import {settings} from "$lib/state.svelte";
import {Utils} from "$lib/utils";

export interface RegisteredUpdate {
    operation: string;
    url: string;
    /** The new code: the one that is saved if the user accepts. Undefined if the file cannot be read without the token. */
    code?: string;
}

export const registered = $state<{updates: RegisteredUpdate[]}>({updates: []});

/** To recognize the code that was skipped, without saving it (cyrb53: it does not have to resist attacks, a skipped code is never used). */
export function fingerprint(code: string) {
    let [a, b] = [0xdeadbeef, 0x41c6ce57];
    for (let i = 0; i < code.length; i++) {
        a = Math.imul(a ^ code.charCodeAt(i), 2654435761);
        b = Math.imul(b ^ code.charCodeAt(i), 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The update of an operation, if there is one the user was not asked about. */
async function update_of(operation: string, {url, code, with_token, fixed, skipped}: RegisteredJavascript): Promise<RegisteredUpdate | undefined> {
    if (fixed || !/^https?:/.test(url)) {
        return undefined;
    }
    const found = await Utils.fetch_registered_code(url, with_token ? 'use' : 'no');
    if (found.code === undefined) {
        // not reachable now: the next time; a private file, registered before the use of the token was saved: ask
        return found.refused && !with_token && settings.github_api_token ? {operation, url} : undefined;
    }
    return found.code === code || fingerprint(found.code) === skipped ? undefined : {operation, url, code: found.code};
}

/** Look for updates, with no question: only the token of files that were registered with it is used. */
export async function look_for_updates() {
    const updates = await Promise.all(Recipe.remote_javascript_operations().map(([operation, value]) => update_of(operation, value)));
    registered.updates = updates.filter(update => update !== undefined);
}

function done({operation}: RegisteredUpdate) {
    registered.updates = registered.updates.filter(update => update.operation !== operation);
}

export async function accept(update: RegisteredUpdate) {
    const operation = await Recipe.update_remote_javascript_operation(update.operation, update.code);
    done(update);
    return operation;
}

/** Not this update: the user is asked again if the file changes. */
export function skip(update: RegisteredUpdate) {
    Recipe.set_remote_javascript_operation(update.operation, {skipped: fingerprint(update.code)});
    done(update);
}

/** The version in use is kept: no more checks, until the operation is registered again. */
export function keep(update: RegisteredUpdate) {
    Recipe.set_remote_javascript_operation(update.operation, {fixed: true});
    done(update);
}

/** Read a private file with the token, now and at the next checks. True if there is an update. */
export async function check_with_token(update: RegisteredUpdate) {
    const {code, error} = await Utils.fetch_registered_code(update.url, 'use');
    if (code === undefined) {
        throw error;
    }
    Recipe.set_remote_javascript_operation(update.operation, {with_token: true});
    const found = await update_of(update.operation, Recipe.get_remote_javascript_operation(update.operation));
    registered.updates = registered.updates.flatMap(other => other.operation !== update.operation ? [other] : found ? [found] : []);
    return found !== undefined;
}

/** Where the user can see what changed: the history of a file on GitHub, or the file. */
export function changes_url(url: string) {
    const [, repository, file] = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/contents\/([^?#]+)/) ?? [];
    return repository ? `https://github.com/${repository}/commits/HEAD/${file}` : url;
}
