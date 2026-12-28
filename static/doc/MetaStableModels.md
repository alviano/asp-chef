The **Meta Stable Models** operation adds to each model the rules that compute the stable models (answer sets) of a reified program.

These are the same models that **Search Models** gives for the program itself. The difference is that now the program is data: other rules can ask questions on it, or change it, before it is solved.

Use it between **Reify Program**, which turns the program into facts, and **Search Models**, which finds the models: there, set **Models to find** to `0` and turn off **Error if the number differs** to have all of them.

[Open an example](/example/MetaStableModels)

§§§§

#### An example

**Reify Program** has the rules
```asp
{ sun }.
{ holiday }.
beach :- sun, holiday.
museum :- holiday, not sun.
```
and **Search Models**, below **Meta Stable Models**, has the constraint
```asp
:- output(museum,B), not conjunction(B).
```
The only model is `holiday. museum.`: the constraint removes the models without `museum`, and the program is not changed.

#### Predicates for your rules

- `hold(A)`: the atom with number `A` is true.
- `conjunction(B)`: all the literals of the tuple `B` are true.
- `output(T,B)`: the program shows `T` if the tuple `B` is true. It connects the names to the numbers.
- `rule(H,B)`, `atom_tuple`, `literal_tuple`...: the program, see **Reify Program**.

The rules added have `#show.`, so that only the atoms of the original program are in the output. To see also an atom of yours, add e.g. `#show ok/0.`

#### Notes

- The order matters: if this ingredient is above **Reify Program**, its rules are reified with the program.
- Grounding simplifies the program before it is reified: atoms that no rule can derive are not there. For example, nothing is left of `a :- a.`
- Weak constraints, `#minimize` and `#maximize` are ignored. To consider them, use **Optimize** instead of **Search Models**, with the rules
```asp
cost(P,L,W) :- minimize(P,B), weighted_literal_tuple(B,L,W).
:~ cost(P,L,W), L > 0, hold(L). [W@P, L]
:~ cost(P,L,W), L < 0, not hold(-L). [W@P, L]
```

#### Options

- **Encode predicate** (default `__base64__`): the predicate of the encoded rules. If you change it, change also the **Decode predicate** of **Search Models**.

#### Other operations

- **Meta Supported Models**, **Meta Classical Models** and **Meta Here and There Models**: the models of other semantics.
- **Unreify Program**: to have the program as rules again.

The rules are from [potassco.org](https://teaching.potassco.org/meta/).
