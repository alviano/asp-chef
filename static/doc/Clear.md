The **Clear** operation drops all the models, and gives one empty model.

Use it to start something new in the same recipe. What comes before is lost for the ingredients below, unless it is in a **Store**: put one before this ingredient, and a **Restore** where the models are needed again.

§§§§

#### Example

A recipe with two independent parts:
1. **Search Models** solves the first problem, and a chart shows it;
2. **Store** keeps its models;
3. **Clear**;
4. **Search Models** solves the second problem, with its own facts;
5. **Restore**, with **Add to the input**, puts together the results of both.

#### One empty model

The output is one empty model, not zero models: the next ingredients run once, with no facts. It is the same also if there were no models in input, so a recipe can go on after a search without solutions.

To remove only the models without atoms, use **Remove Empty Models**.
