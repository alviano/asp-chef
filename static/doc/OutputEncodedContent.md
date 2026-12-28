The **Output Encoded Content** operation shows as text the Base64-encoded content of each model.

The content is in the atoms of **Predicate** (default `__base64__`), as those written by **Encode**, **GitHub** or **Pack Program**. Use it to check a text, or a program, before the ingredient that reads it.

These atoms are removed from the output, and the others are forwarded. To go on using the content, enable **Keep encoded content**.

[Open an example](/example/OutputEncodedContent)

§§§§

#### Example

With the input
```asp
guest("Dr. Neri",12). guest("Ms. Costa",7).
```
and this content in **Encode**
```markdown
The table is booked for these guests:
{{ #show ul(N, {{f"seat ${S}"}}) : guest(N,S). #show sort(1). }}
Total: {{= X : X = #count{N : guest(N,_)} }}
```
the ingredients **Expand Mustache Queries** and **Output Encoded Content** show
```
The table is booked for these guests:
- Dr. Neri, seat 12
- Ms. Costa, seat 7
Total: 2
```
Mustache queries are not expanded by this operation: without **Expand Mustache Queries**, you see them as they are written.

#### Options

- **Predicate** (default `__base64__`): its atoms contain the text to show. The texts of a model are one below the other, and `§` separates the models.
- **Keep encoded content** (default off): leaves the encoded atoms in the output.
- **Readable names** (default on): in compiled programs, long names of variables (`X` followed by a long hexadecimal code) are shown as `X1`, `X2`... Only what you see changes, not the atoms.
- **MiniZinc names** (default off): with **Readable names**, uses names that are valid in MiniZinc.

The height (default 200 pixels) changes by dragging the line below the text.

To show formatted text, use **Markdown**. To replace the models with the decoded atoms, use **Decode Input**.
