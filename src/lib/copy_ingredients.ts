import {link_of, remember_copied} from "$lib/ingredient_clipboard";
import {Recipe} from "$lib/recipe";
import {is_ingredient} from "$lib/selected";
import {PASTE} from "$lib/shortcut";
import {recipe} from "$lib/stores";
import {Utils} from "$lib/utils";
import {get} from "svelte/store";

/** The ingredients from `first` to `last` go in the clipboard: in that of the event, if there is one. */
export async function copy_ingredients(first: number, last: number, event?: ClipboardEvent) {
    const ingredients = get(recipe).slice(first, last + 1).filter(is_ingredient);
    if (ingredients.length === 0) {
        return;
    }
    const link = link_of(ingredients);
    if (event) {
        event.clipboardData.setData('text/plain', link);
        event.preventDefault();
        if (event.type === 'cut') {
            Recipe.remove_many(first, last, 'cut');
        }
    } else {
        try {
            await navigator.clipboard.writeText(link);
        } catch (error) {
            Utils.snackbar("Not copied", {body: String(error), color: 'error'});
            return;
        }
    }
    await remember_copied(link);
    if (event?.type !== 'cut') {
        Utils.snackbar(`${ingredients.length === 1 ? 'Ingredient' : `${ingredients.length} ingredients`} copied: ${PASTE} adds ${ingredients.length === 1 ? 'it' : 'them'}, also to another recipe`, {color: 'success'});
    }
}
