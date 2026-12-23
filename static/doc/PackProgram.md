The **Pack Program** operation packs each input part to a program.

Each program is stored in a `__base64__` predicate.

§§§§

This operation takes all the atoms in each model and combines them into a single Base64-encoded string, which is then wrapped in a predicate (default: `__base64__`).

#### How it works

Unlike **Encode Input**, which takes the entire input stream (multiple models) and packs it into one fact, **Pack Program** works on each model individually:
- For each model in the input, it collects all atoms.
- Each atom is written as a fact, except for atoms of the **Decode/Encode** predicate (default `__base64__`): their content is Base64-decoded and included as it is (so, already packed programs can be packed again together with other atoms).
- Everything is concatenated into a single text block (an ASP program), re-encoded, and wrapped in the same predicate: each model is replaced by a single atom `__base64__("...")`.

#### Use Case: Recursive Solving

A common pattern is to have a recipe that generates a set of rules as facts, packs them into a program, and then passes them to a **Search Models** or **Intersection** operation to be solved.

#### Example

If a model contains:
```asp
edge(1,2).
__base64__("YSA6LSBiLg==").
```
where `YSA6LSBiLg==` is the Base64 encoding of `a :- b.`, applying **Pack Program** will result in a single fact `__base64__(...)` containing the Base64 encoding of:
```asp
edge(1,2).
a :- b.
```

This allows you to dynamically build programs from atoms and then "activate" them for solving.

