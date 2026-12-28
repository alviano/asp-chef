The **Select Model** operation keeps one of the models in input, and drops the others.

Choose the model with the slider: 1 (the default) is the first one. If there are fewer models than the chosen number, the recipe stops with the error `invalid index`.

For the last model, put **Reverse Models** before this ingredient and select the first.

[Open an example](/example/SelectModel)

§§§§

#### When to use it

- To look at one solution at a time, e.g., with a chart below: move the slider to browse the solutions.
- To take the best model after sorting: **Sort by Increasing Size** and model 1 give the smallest one.

The slider goes from 1 to the number of models in input, so the previous ingredient must give more than one: in **Search Models**, set the number of models to 0 to have them all.

#### Common mistakes

- The number is not updated when the input changes: with fewer models, `invalid index 5` means that there is no fifth model now.
- A **Slider** ingredient does not choose the model: it adds a number to the models, for the rules below.

#### Other operations

- **Optimize** finds the best models without computing all of them.
- **Merge** puts all the models in one, to compare them with rules.
