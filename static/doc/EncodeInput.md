The **Encode Input** operation packs all the models in input in a single text, encoded in Base64 in `__base64__("...")`.

By default the output is one model with only this atom. With **Echo**, the models are kept, and each of them has the atom with all the models.

**Decode Input** gives the models back. If there is one model, **Search Models** can read it, too: it decodes `__base64__` as facts. The name `__base64__` can be changed.

§§§§

#### Example

The two models
```asp
a.
§
b.
```
become
```asp
__base64__("YS4KwqcKYi4=").
```
The encoded text is what you see above: the facts, and `§` between the models. With **Echo**, the output is
```asp
a.
__base64__("YS4KwqcKYi4=").
§
b.
__base64__("YS4KwqcKYi4=").
```

#### When to use it

- To give facts to an ingredient that reads an encoded text.
- To let each model see all the others, with **Echo** (**Merge** does it with atoms that rules can read).

**Search Models** cannot read a text with many models: `§` is a syntax error for clingo.

#### Other operations

- **Encode** encodes a text written in the recipe.
- **Store** and **Restore** are simpler, to use the models again below.
