The **Decode Input** operation reads the models written in an encoded text, as if it were the input of the recipe.

The text is in atoms `__base64__("...")` (the name can be changed), made by **Encode Input**, **Encode**, **GitHub**... It is an ASP program, usually only facts; `§` separates the models.

The encoded atom and the other atoms of the model are dropped, unless **Echo** and **Include Others** are active.

[Open an example](/example/DecodeInput)

§§§§

#### Example

The text `part1. § part2.` is encoded in
```asp
__base64__("cGFydDEuIMKnIHBhcnQyLg==").
```
and gives two models:
```asp
part1.
§
part2.
```

#### Options

- **Echo** (off by default) keeps the encoded atom.
- **Include Others** (off by default) keeps the other atoms. With `§` in the text they are not in all the models: those before the encoded atom go to the first model, those after it to the last one.

#### Details

- If the text has rules, each part gives its first answer set.
- A model with no encoded atom gives an empty model.
- A text that is not a program stops the recipe with the error of clingo.

#### Other operations

- **Search Models** decodes `__base64__`, too, with other rules and all the answer sets, but not `§`.
- **Extract Facts** finds the atoms in a text that is not a program.
