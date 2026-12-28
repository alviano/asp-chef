The **Unreify Program** operation turns the facts given by **Reify Program** back into an ASP program, encoded in an atom `__base64__`.

Use it after a **Search Models** that changes those facts: a **Search Models** below solves the new program, and **Output Encoded Content** shows it.

The names of the atoms come from the `output` facts. Atoms without a name, and those that are always true, are written `__atom__(1)`. The program shows the original atoms with `#show` directives: add `#show.` in the **Search Models** below, or these atoms can be in the output twice.

[Open an example](/example/UnreifyProgram)

§§§§

#### Input and output

**Reify Program** with the rules
```asp
{ a; b }.
c :- a, not b.
d :- 2 { a; b; c }.
```
and then **Unreify Program** give the program
```asp
{a; b}.
c :- not b, a.
d :- __atom__(4).
__atom__(4) :- #sum{1 : a; 1 : b; 1 : c} >= 2.
#show a : a.
#show b : b.
#show c : c.
#show d : d.
```
The program is equivalent, but it is not the text that was written: it is ground, and aggregates have their own atoms.

#### Change a program

1. **Reify Program**: the rules become facts.
2. **Search Models**: other rules change the facts. For example, to turn each rule with a head into a choice:
```asp
#show rule(choice(H),B) : rule(disjunction(H),B), atom_tuple(H,_).
#show rule(disjunction(H),B) : rule(disjunction(H),B), not atom_tuple(H,_).
#show rule(choice(H),B) : rule(choice(H),B).
#show atom_tuple/1. #show atom_tuple/2.
#show literal_tuple/1. #show literal_tuple/2.
#show output/2.
```
3. **Unreify Program**: the facts become rules.
4. **Search Models**: the new program is solved.

If you only need the models, and not the program, **Meta Stable Models** is shorter.

#### Options

- **Encode predicate** (default `__base64__`): the predicate of the encoded program.
- **Atom predicate** (default `__atom__`): the predicate for the atoms without a name.
- **Show directives** (default on): add to the program a `#show` for each `output` fact.
- **Unconditional Show to Facts** (default off): what is always shown becomes a fact. Use it to have the names of the facts of the original program: `x.` instead of only `__atom__(1).`
- **Echo** (default off): keep the facts of the reified program in the output.

#### Notes

- Only rules and what is shown are turned back. Weak constraints, `#minimize`, `#external`, `#edge` and `#heuristic` are not: their facts stay in the model.
- Other atoms of the model are kept, and they are facts for the **Search Models** below.
- An atom is named only if it is shown by itself, as `#show a : a.`, or by default.
