The **Encode** operation adds to each model a text, encoded in Base64 in the atom `__base64__("...")`.

The text can be anything that is not a set of facts: rules for **Search Models**, the configuration of a chart, a CSV, a template with Mustache queries. The ingredient that uses it decodes it.

**Predicate** must be the one that the other ingredient reads: `__base64__` is the default for **Search Models**, while charts have their own (e.g., `__chart__`).

[Open an example](/example/Encode)

§§§§

#### Example

With the text
```asp
can_vote(P) :- age(P,A), A >= 18.
```
the model `age(bob,18).` becomes
```asp
age(bob,18).
__base64__("Y2FuX3ZvdGUoUCkgOi0gYWdlKFAsQSksIEEgPj0gMTgu").
```
and a **Search Models** below, with no other rules, gives `age(bob,18). can_vote(bob).`

#### Options

- **Predicate** (default `__base64__`) wraps the encoded text.
- **Language** (default plain text) is only for the colours and the suggestions of the editor: ASP, JavaScript, JSON or Python.

#### Text that depends on the data

The text is not changed by this ingredient, but it can contain Mustache queries, as `{{= X : name(X) }}`. Markdown, charts, tables and forms expand them on the atoms of the model when they use the text. For the other ingredients, put an **Expand Mustache Queries** in between.

#### Common mistakes

- **Search Models** decodes `__base64__` as a program: if the text is not for it, change **Predicate**, otherwise a syntax error is reported.
- The text is added to every model: with 10 models in input, a chart is drawn 10 times. Select one with **Select Model**, or join them with **Merge**.

To encode the atoms of the models, instead of a text, use **Encode Input**.
