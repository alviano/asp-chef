The **Meta Supported Models** operation adds to each model the rules that compute the supported models of a reified program.

In a supported model each true atom has a rule whose body is true, as in a stable model, but atoms can support each other in a circle. Every stable model is supported, but not the opposite.

Use it between **Reify Program**, which turns the program into facts, and **Search Models**, which finds the models: there, set **Models to find** to `0` and turn off **Error if the number differs** to have all of them.

[Open an example](/example/MetaSupportedModels)

§§§§

#### Stable and supported models

For the program
```asp
{ invited }.
ann :- invited.
ann :- bob.
bob :- ann.
```
- the stable models are `{}` and `{invited, ann, bob}`;
- the supported models are these two, and `{ann, bob}`: Ann goes because of Bob, and Bob because of Ann.

If no atom depends on itself through positive literals, stable and supported models are the same. Use it to find out if the circles in a program matter: if the two outputs differ, they do.

#### Notes

- The order matters: if this ingredient is above **Reify Program**, its rules are reified with the program.
- Grounding simplifies the program before it is reified: atoms that no rule can derive are not there. For example, nothing is left of `a :- a.`
- Weak constraints, `#minimize` and `#maximize` are ignored.

#### Options

- **Encode predicate** (default `__base64__`): the predicate of the encoded rules. If you change it, change also the **Decode predicate** of **Search Models**.

#### Other operations

- **Meta Stable Models**: without the circles.
- **Meta Classical Models**: atoms can be true without any rule.
- **Meta Here and There Models**.

The rules are from [potassco.org](https://teaching.potassco.org/meta/).
