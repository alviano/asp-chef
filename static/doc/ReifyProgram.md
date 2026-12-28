The **Reify Program** operation turns an ASP program into facts that describe its rules, so that other rules can read or change it.

The program is made of the rules in the editor, the atoms of the model as facts, and the content of the encoded atoms (`__base64__`). Each input model is replaced by the facts `rule`, `atom_tuple`, `literal_tuple`, `output`... of its program.

The program is ground first: the facts describe the instances of the rules, without variables. Below it, use **Meta Stable Models** to find the models, **Search Models** with rules on the facts, or **Unreify Program** to have a program again.

[Open an example](/example/ReifyProgram)

§§§§

#### Input and output

The program
```asp
{ a }.
b :- a.
```
gives
```asp
atom_tuple(0). atom_tuple(0,1). literal_tuple(0). rule(choice(0),normal(0)).
atom_tuple(1). atom_tuple(1,2). literal_tuple(1). literal_tuple(1,1). rule(disjunction(1),normal(1)).
output(a,1). literal_tuple(2). literal_tuple(2,2). output(b,2).
```

#### The facts

Atoms are numbers: here `a` is 1 and `b` is 2. A negative number is a negated atom.
- `rule(HEAD,BODY)`: the head is `disjunction(H)` or `choice(H)`; the body is `normal(B)` or, for aggregates, `sum(B,BOUND)`.
- `atom_tuple(H)` and `atom_tuple(H,A)`: the atoms of a head. Without atoms, the rule is a constraint.
- `literal_tuple(B)` and `literal_tuple(B,L)`: the literals of a body. Without literals, it is always true.
- `weighted_literal_tuple(B,L,W)`: the literals of an aggregate or of a cost, with their weight.
- `minimize(P,B)`: weak constraints and `#minimize`, for the level of priority `P`.
- `output(T,B)`: the program shows `T` if the body `B` is true. It gives the names of the atoms.
- `external`, `edge` and `heuristic`: for the directives with these names.

To write the name of an atom next to its number: `name(A,X) :- output(X,B), literal_tuple(B,A).` The atoms that are always true have no number in `output`: their `B` has no literals.

#### Options

- **Decode predicate** (default `__base64__`): the content of its atoms is added to the program.
- **Keep encoded content** (default off): the encoded atoms are also facts of the program, so they are reified, too.
- **Input as constraints** (default off): each input atom `p` is the constraint `:- not p.` instead of a fact.

#### Notes

- Grounding simplifies the program. Rules that can never be applied are removed: nothing is left of `a :- b.` if there is no rule for `b`. Facts are removed from the bodies: with `b. a :- b.` also `a` is a fact.
- With `#show`, only the atoms shown have a name in `output`.
- The input atoms are part of the program: they are not in the output as they were.
