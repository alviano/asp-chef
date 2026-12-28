The **Extract Facts** operation finds the atoms written in a text, and adds them to the model.

The text is in atoms `__base64__("...")`, e.g., the answer of an LLM or a page of notes: everything that looks like `predicate(...)` is taken, the rest is ignored. The encoded text is dropped, unless **Echo** is active.

Atoms without arguments are not found, and the arguments cannot contain `)`: `f(g(1))` is not read. What cannot be read is skipped, with a message.

[Open an example](/example/ExtractFacts)

§§§§

#### Example

From the text
```text
Some text with a fact: person(john, 25). And another one: city(new_york), is_ready.
```
the output has
```asp
person(john,25).
city(new_york).
```
The final `.` is not needed, and `is_ready` is not found.

#### What is not read

- Functions and tuples in the arguments, and strings with `)`.
- The minus of negated atoms: from `-open(1)` the atom is `open(1)`.
- Words before a parenthesis, as `see (page 3)`, look like an atom, and give a message.
- Names with a capital letter, as `Rome(1)`.
- Rules are not run: from `a(1) :- b(1).` both the atoms are taken, also if `b(1)` is false.

#### If something cannot be read

| | **Block Process** off (default) | **Block Process** on |
|---|---|---|
| **Raise Error** off (default) | it is skipped, with a message | the whole model is dropped, with a message |
| **Raise Error** on | the recipe stops with an error | the recipe stops with an error, at the first problem |

#### Other operations

- **Decode Input** and **Search Models** read a text that is a correct program, with everything that ASP allows.
- **Regex Substitution** can prepare a text in another format, before this ingredient.
