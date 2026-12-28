The **Confetti.js** operation shows an animation with confetti, for example when a solution is found.

There is an animation for each atom of **Predicate** (default `__confetti__`), whose argument is a Base64-encoded object with the settings: write it with **Encode**. It can be relaxed JSON, with mustache queries on the model.

These atoms are removed from the output, unless **Echo** is on; the others are forwarded. The animation starts at each run of the recipe, and needs the network.

[Open an example](/example/Confetti.js)

§§§§

#### Example

With the input `size(5).`, this content in **Encode**, with predicate `__confetti__`, gives 200 particles:
```javascript
{
  particleCount: {{= N*40 : size(N) }},
  spread: 90,
  origin: { y: 0.6 },
}
```
In https://catdad.github.io/canvas-confetti/ there are other examples: take the object in the call of `confetti(...)`. Functions are not possible in the JSON.

#### Confetti only for some models

The atom is in all the models that arrive to **Encode**. If **Search Models** finds no model, there is no animation.

#### Options

- **Predicate** (default `__confetti__`): its atoms contain the settings.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the settings in the output.
