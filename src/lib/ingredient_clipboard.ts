// Ingredients in the clipboard: a link to a recipe with only them, that is also good for a message or for an ingredient Recipe.
//
// Links come from anyone, and here their ingredients would read the data of the recipe they are added to: those that were not
// copied in this browser are added only if the user agrees (see paste in SelectionKeys.svelte).
import {resolve} from "$app/paths";
import {consts} from "$lib/consts";
import {decode_recipe_hash, encode_recipe_json, type Ingredient} from "$lib/core/recipe_format";
import {is_ingredient} from "$lib/selected";

const COPIED = 'copied-ingredients';    // in the local storage, that the code of recipes cannot read or write

export const link_of = (ingredients: Ingredient[]) =>
    `${consts.DOMAIN}${resolve('/')}#${encode_recipe_json({recipe: ingredients.filter(is_ingredient)}).slice(0, -1)}%21`;

async function digest(text: string): Promise<string> {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
    return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** What is copied now, also for the other tabs: not the ingredients, that can have data of the user. If it fails, there is just a question more. */
export async function remember_copied(link: string) {
    try {
        localStorage.setItem(COPIED, await digest(link));
    } catch { /* no storage, or not a secure page */ }
}

export async function was_copied_here(link: string): Promise<boolean> {
    try {
        return localStorage.getItem(COPIED) === await digest(link);
    } catch {
        return false;
    }
}

/** The link in a text, if it is only that. */
export function link_in(text: string): URL | undefined {
    text = text.trim();
    if (!/^https?:\/\/\S+$/.test(text) || !URL.canParse(text)) {
        return undefined;
    }
    const url = new URL(text);
    return is_short(url) || /(!|%21)$/.test(url.hash) ? url : undefined;
}

/** Only of this site: the others have nothing to do with recipes. */
export const is_short = (url: URL) => [consts.DOMAIN, consts.SHORT_LINKS_DEFAULT_DOMAIN].some(site => URL.canParse(site) && new URL(site).host === url.host) &&
    /^(\/v\d+)?\/s\/./.test(url.pathname);

/** The ingredients of a link that is not short, and whether it has an input too. */
export function ingredients_in(link: string): {ingredients: Ingredient[], has_input: boolean, replaces_input: boolean} {
    const {hash} = new URL(link), {recipe, input} = decode_recipe_hash(hash);
    // an ingredient Recipe cannot use a link with an input before the recipe (/open)
    return {ingredients: recipe.filter(is_ingredient), has_input: input.trim() !== '', replaces_input: hash.includes(';')};
}
