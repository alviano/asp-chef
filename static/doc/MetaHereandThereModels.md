The **Meta Here and There Models** operation adds to each model the rules that compute the here-and-there models of a reified program.

A here-and-there model is a pair of sets of atoms, H (_here_) and T (_there_), with H contained in T. Each atom `a` is in the output as `(a,h)` if it is in H, and as `(a,t)` if it is in T. A stable model is a pair with H = T, if there is no other pair with the same T.

Use it between **Reify Program**, which turns the program into facts, and **Search Models**, which finds the models: there, set **Models to find** to `0` and turn off **Error if the number differs** to have all of them.

[Open an example](/example/MetaHereandThereModels)

§§§§

#### Why there is no stable model

The program
```asp
power.
broken :- power, not broken.
```
has no stable models. Its here-and-there models are
```asp
(power,h). (power,t). (broken,t).
§
(power,h). (power,t). (broken,h). (broken,t).
```
The second has H = T, but the first has the same T and a smaller H: `broken` is true _there_, but nothing proves it _here_.

In the same way, `a :- not b. b :- not a.` has 6 of these models. For T = `{a,b}` there are 4, so `{a,b}` is not stable.

#### Strong equivalence

Two programs with the same here-and-there models can replace each other inside any larger program. Compare the outputs of two recipes, but with care: **Reify Program** simplifies each program while grounding, as if it were complete. Add a choice, as `{ a; b }.`, for the atoms that another program could derive.

#### Notes

- The order matters: if this ingredient is above **Reify Program**, its rules are reified with the program.
- Grounding simplifies the program before it is reified: atoms that no rule can derive are not there. For example, nothing is left of `a :- a.`
- Weak constraints, `#minimize` and `#maximize` are ignored.
- `(a,h)` is a tuple, not an atom. To use it in the rules below, choose a predicate in that **Search Models**: `#show here(X) : output(X,B), conjunction(B,h).`

#### Options

- **Encode predicate** (default `__base64__`): the predicate of the encoded rules. If you change it, change also the **Decode predicate** of **Search Models**.

#### Other operations

- **Meta Stable Models**, **Meta Supported Models** and **Meta Classical Models**. The classical models are the sets T with a pair where H = T.

The rules are from [potassco.org](https://teaching.potassco.org/meta/).
