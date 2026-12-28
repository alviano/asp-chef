The **HackMD** operation reads a public note of HackMD, and adds its content to each model.

The content is Base64-encoded in an atom of **Predicate** (default `__base64__`), ready for **Markdown** (to show the note) or **Search Models** (to run the rules that it contains).

Write the address of the note, as `https://hackmd.io/...`. The note must be _published_, or _readable by everyone_: with a private note the recipe stops with `Failed to fetch`.

[Open an example](/example/HackMD)

§§§§

#### Shared rules

Several people can write the rules of a recipe together in a note:

1. **HackMD** reads the note.
2. **Search Models** decodes the atoms `__base64__`, and runs their content with its own rules.

The whole note must be a program, without titles or fences for code: they are syntax errors for clingo. Other texts can be in comments, after `%`.

If the note contains facts that replace the input, use **Decode Input** in place of **Search Models**.

#### Notes with queries

**Markdown** expands the mustache queries of the note on the atoms of the model. So, a note can be the template of a report: `There are {{= N : N = #count{X : person(X)} }} people.`

#### Options

- **Predicate** (default `__base64__`): wraps the content of the note.
- The URL (default empty): if it is empty, the input does not change.

#### Changes of the note

The browser may keep a copy of the note. If you don't see a change, add **Set HTTP Cache Policy** with value `reload` before this ingredient, and press **Reload** when the note changes.
