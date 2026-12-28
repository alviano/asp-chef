<script>
    import {resolve} from "$app/paths";
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    try {
        const hash = location.hash || ";";
        const [replacement, recipe] = hash.slice(1).split(';');
        const replace = replacement ? Utils.uncompress(replacement) : { input: "" };
        const data = /** @type {any} */ (recipe ? Recipe.deserialize(recipe) : { recipe: [] });
        delete data.input;
        const new_recipe = Recipe.serialize(replace.input, {...data});
        location.href = `${resolve('/')}#${new_recipe}`;
    } catch (error) {
        // as text: the error may quote parts of the link, which comes from anyone
        document.body.textContent = String(error);
    }
</script>

