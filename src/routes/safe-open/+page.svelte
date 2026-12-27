<script>
    import {resolve} from "$app/paths";
    import {Recipe} from "$lib/recipe";

    try {
        const recipe = location.hash.slice(1);
        const data = Recipe.deserialize(recipe);
        const the_input = data.input;
        delete data.input;
        const new_recipe = Recipe.serialize(the_input, {...data, pause_baking: true});
        location.href = `${resolve('/')}#${new_recipe}`;
    } catch (error) {
        // as text: the error may quote parts of the link, which comes from anyone
        document.body.textContent = String(error);
    }
</script>

