The **Documentation** operation shows the documentation of the operations, and can add it to the models.

Write part of a name in the filter to see only some operations. The filter is a regular expression, and ignores the case.

If **Output predicate** is not empty, each model receives a fact for each operation found, with its documentation (Base64-encoded): for example, to give it to **@LLMs/Chat Completion**. With an empty filter these are the documents of all operations, a long text for an LLM.

§§§§

#### Filter

- `^@`: the operations of all the groups with a prefix, as `@LLMs` and `@dumbo`;
- `^@dumbo/`: those of one group;
- `input`: those with "input" in the name;
- `^(Encode|Search Models)$`: exactly these two.

Only names are searched, not the text of the documents.

#### Options

- **Height** (default 500): the height of the ingredient, in pixels.
- **Schema** (default off): adds to each document the options of the operation, with type, default and description, in JSON. Turn it on if an LLM has to write ingredients.
- **Output predicate** (default empty): the predicate of the facts.
- **HTML** (default off): the facts contain HTML instead of Markdown.

#### Output

With `doc` as **Output predicate** and `^Encode$` as filter, each model receives one atom `doc("...")`. The decoded text starts with
```markdown
## Encode
```
followed by the short description and the details. To read it, use **Output Encoded Content**, or **Markdown** with the same predicate.

For the templates of `@dumbo`, there is **@dumbo/Template Documentation**.
