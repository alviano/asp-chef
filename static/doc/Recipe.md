The **Recipe** operation takes a URL representing another recipe and adds that recipe as an ingredient.

This operation is practically equivalent to copying all ingredients of a recipe into another recipe.

Note that ASP Chef URLs also contain input, as well as flags to encode input and decode output.
Such content is ignored, as well as anything preceding `#`.

The ingredients of the recipe ingredient can be added to the main recipe (explode button). Similarly, the ingredients following the recipe ingredient can be imploded into it (implode button, with the number of ingredients to implode; 0 for all), actually replacing its URL.

§§§§

This operation is the fundamental mechanism for **modularity** and **reuse** in ASP-chef. It allows you to build complex systems by nesting logic and visualizations.

#### Composition vs. Flat Recipes

When you add a **Recipe** ingredient, it acts as a black box that processes input models according to its internal steps.
- **Nested**: Keep the recipe as a single ingredient to maintain a clean top-level view.
- **Explode**: If you want to see or modify the individual steps of the sub-recipe within your current recipe, click the **Explode** button. This will "unpack" all its ingredients into the main list.
- **Implode**: You can "implode" the N ingredients right after the **Recipe** ingredient (0 for all the following ingredients) into it, making your workflow more organized. The imploded ingredients are removed from the main list and their recipe becomes the URL of the **Recipe** ingredient.

#### Parameterization

You can pass data into a sub-recipe simply by having it precede the **Recipe** ingredient. The sub-recipe will receive the current models as its "Input".

#### Predicate Mapping

Predicates in input can be renamed before being passed to the sub-recipe: each **Predicate mapping** pairs a predicate used in the recipe with a predicate in input (the latter is replaced with the former). For example, if the sub-recipe works on `edge/2` and your models contain `link/2`, map `edge` from `link`.

#### Name, Register and Lock

- **Name**: a name for the recipe; together with the URL, it can be used to register the recipe as a new operation (**Register** button), to be found in the Operations panel.
- **Lock recipe** / **Edit recipe**: a locked recipe hides the name, URL, and implode/explode controls, and its predicate mappings cannot be changed (default: unlocked).

#### Use Cases

*   **Logic Libraries**: Create a recipe that defines a set of complex ASP rules and reuse it across multiple projects.
*   **Dashboards**: Build a standard visualization (e.g., a specific Chart.js layout) and pull it into different recipes to visualize different datasets.
*   **Shared Collaborations**: Link to a recipe hosted on a URL (like a shared link) to ensure you are always using the latest version of a logic module.

