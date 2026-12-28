**Deprecated**: use **Confetti.js**. Recipes that have this operation still work.

The **@deprecated/Confetti** operation shows an animation with confetti, once for the configuration written in the ingredient (if it is not empty), and once for each atom `__confetti__("...")` in input, whose text is a Base64-encoded configuration.

A configuration is a JSON object: see [the examples of confetti](https://catdad.github.io/canvas-confetti/). The input is forwarded, without the atoms of **Configuration** (`__confetti__`) unless **Echo** is on.

§§§§

To use an example of the site, remove the call to the function `confetti()`, and write its argument in JSON: names between double quotes.

For example,
```javascript
confetti({
  particleCount: 100,
  spread: 70,
  origin: { y: 0.6 }
})
```
becomes
```json
{
  "particleCount": 100,
  "spread": 70,
  "origin": { "y": 0.6 }
}
```
