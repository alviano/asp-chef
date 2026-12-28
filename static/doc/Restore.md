The **Restore** operation gives back the models kept by a **Store** ingredient above it.

Choose the ingredient in **Stored models**: a new **Restore** starts with the last one above it. The input is dropped by default; with **Add to the input**, each input model is joined with each stored model.

The **Store** must be above, and not skipped: otherwise the recipe stops with the error `The models are not stored`.

[Open an example](/example/Restore)

§§§§

#### Example

If the stored model is `cost(rent,700). cost(food,300).` and the input is `total(1000).`, the output is
- `cost(rent,700). cost(food,300).` by default;
- `total(1000). cost(rent,700). cost(food,300).` with **Add to the input**.

#### How many models

With **Add to the input**, the models are the product of the two: 2 models in input and 3 stored ones give 6. In particular, no models in input (or none stored) give no models. To join everything in one model, add an **Input Union**.

Atoms that are both in the input and in the stored model are given twice. It makes no difference for the ingredients that run clingo, but it does for those that count or draw the atoms: put a **Search Models** without rules after this ingredient, to remove the repetitions.

#### Quick buttons

Between two ingredients, the bookmark adds a **Store**, and the arrow adds a **Restore** of the last **Store** above, with **Add to the input** active.
