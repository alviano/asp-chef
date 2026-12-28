The **Pack Program** operation puts all the atoms of each model in one program, encoded in a single atom `__base64__`.

Atoms become facts of the program. The atoms that are already encoded are decoded, and their content is added as it is. In this way, the facts of the model and the rules of **Encode** or **GitHub** ingredients are one program.

Nothing else is left in the model. A **Search Models** below adds the program to its rules; **Output Encoded Content**, or **Decode** in the output panel, shows its text.

[Open an example](/example/PackProgram)

§§§§

#### Input and output

The model
```asp
edge(1,2).
__base64__("YSA6LSBiLg==").
```
where the encoded text is `a :- b.`, becomes one atom `__base64__("...")`, with the text
```asp
edge(1,2).
a :- b.
```

#### When to use it

- To copy, download or send to a **Server** a whole program, with its data.
- To protect the atoms of a model from the next ingredients, that then see only one atom.

It is not needed before **Search Models**: this already uses the atoms of the model and their encoded content.

#### Options

- **Decode/Encode** (default `__base64__`): the predicate of the atoms to decode, and of the result. Atoms encoded with other predicates are written as facts, not decoded.

#### Notes

- Each model gives one model. An empty model gives an empty program.
- **Encode Input**, instead, puts the text of all the input, with all its models, in one atom.
