<!--
https://tinyurl.com/aschef points to https://asp-chef.alviano.net/s

register https://tinyurl.com/SOMETHING pointing to https://asp-chef.alviano.net/s/PATH#USERNAME/REPOSITORY
to use this shortening service on other GitHub accounts and repository
-->

<script>
    import {resolve} from '$app/paths';
    import {page} from '$app/state';
    import {Recipe} from "$lib/recipe";

    async function fetch_url() {
        const url = await Recipe.expand_if_short_link(page.url.href, false);
        if (url.toString() !== location.href.toString()) {
            location.href = url.replace(/^\//, resolve('/'));       // in this version of the app: it leaves for another one, if needed
        } else {
            throw new Error("Unable to resolve the provided short link.");
        }
    }

    const fetching = fetch_url();   // not in the template, which would track the state read by it
</script>

{#await fetching}
    Loading URL...
{:catch error}
    {error}
{/await}
