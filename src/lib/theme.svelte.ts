// Light or dark: the editor as the user (or the system) wants, a page as its author wants.
import {MediaQuery} from "svelte/reactivity";
import {settings, ui} from "$lib/state.svelte";
import {is_page} from "$lib/view";

const system_dark = new MediaQuery('(prefers-color-scheme: dark)', false);

const user_dark = () => settings.theme ? settings.theme === 'dark' : system_dark.current;

/** The colors now are the dark ones. */
export function is_dark(): boolean {
    return is_page(ui) && ui.page_colors !== 'reader' ? ui.page_colors === 'dark' : user_dark();
}

/** Turns the dark colors of the editor on and off; what the system also wants is not saved, to follow the system again. */
export function toggle_dark() {
    const dark = !user_dark();
    settings.theme = dark === system_dark.current ? '' : dark ? 'dark' : 'light';
}

/** Applies the colors to the page; `app.html` starts from the last ones, before the app is loaded (no flash). */
export function apply_theme(dark: boolean) {
    document.documentElement.dataset.theme = dark ? 'chef-dark' : 'chef';
    try {
        localStorage.setItem('last-theme', dark ? 'dark' : 'light');
    } catch {
        // only the start of the next visit
    }
}
