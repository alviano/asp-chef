The **Meta Classical Models** operation adds to each model the rules that compute the classical models of a reified program.

In a classical model each rule is only an implication: if the body is true, the head is true. An atom can be true without a reason, so every stable model is a classical model, but not the opposite.

Use it between **Reify Program**, which turns the program into facts, and **Search Models**, which finds the models: there, set **Models to find** to `0` and turn off **Error if the number differs** to have all of them.

[Open an example](/example/MetaClassicalModels)

§§§§

#### Stable and classical models

| Program | Stable models | Classical models |
|---|---|---|
| `a :- not b. b :- not a.` | `{a}`, `{b}` | `{a}`, `{b}`, `{a,b}` |
| `a :- not a.` | none | `{a}` |
| `{ c }. a :- c. a :- a.` | `{}`, `{a,c}` | `{}`, `{a}`, `{a,c}` |

Use it to compare the two semantics, or to find out why a program has no stable models: if it has no classical models either, the constraints are in contradiction; otherwise, some atoms have no rule that supports them, or support each other in a circle.

#### Notes

- The order matters: if this ingredient is above **Reify Program**, its rules are reified with the program.
- Grounding simplifies the program before it is reified: atoms that no rule can derive are not there. For example, nothing is left of `a :- a.`
- Weak constraints, `#minimize` and `#maximize` are ignored.
- Atoms that the program does not show can differ, too: then the same model is in the output more than once. **Unique** leaves one of them.

#### Options

- **Encode predicate** (default `__base64__`): the predicate of the encoded rules. If you change it, change also the **Decode predicate** of **Search Models**.

#### Other operations

- **Meta Supported Models**: each true atom needs a rule with a true body. They are between the stable and the classical models.
- **Meta Stable Models** and **Meta Here and There Models**.

The rules are from [potassco.org](https://teaching.potassco.org/meta/).
