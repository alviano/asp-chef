import {resolve} from "$app/paths";
import {consts} from "$lib/consts";
import {encode_recipe_json, type Ingredient} from "$lib/core/recipe_format";
import {is_ingredient} from "$lib/selected";

/** A link to a recipe with only these ingredients. */
export const link_of = (ingredients: Ingredient[]) =>
    `${consts.DOMAIN}${resolve('/')}#${encode_recipe_json({recipe: ingredients.filter(is_ingredient)}).slice(0, -1)}%21`;
