The **Store** operation stores input in memory.

The models can be restored later, by an ingredient **Restore** below this one: click **Add a Restore**, or the arrow between two ingredients.

§§§§

This operation acts as a "named checkpoint" in your recipe, allowing you to save the current state of models and retrieve them later, even after they have been modified by intermediate ingredients.

#### How it works

When the recipe execution reaches a **Store** ingredient, it takes the current set of models and saves them in a global memory map using the ingredient's unique **ID**. The ID is assigned automatically and cannot be chosen; **Copy ID** is for recipes written by hand.

The **Name** is optional: **Restore** shows it in its list, in place of "Store".

#### Usage Scenario: Branching and Merging

1.  **Store**: Save the results of an initial computation (the bookmark between two ingredients adds a **Store** there).
2.  *Process A*: Perform several operations that transform the data into a specific format.
3.  **Restore**: Retrieve the stored models, by choosing the Store in the **Stored models** field. Since **Restore** can be configured to echo the current input, you can effectively "join" the current state with the stored state.

#### Interaction with Restore

Place a **Store** ingredient early in your recipe, and a **Restore** ingredient later. The Store lists the ingredients that restore its models: a click goes there. This creates a non-linear data flow within your recipe.
