The **Markdown** operation shows a text with titles, tables, lists, links, images and formulas, filled with the data of each model.

The text is Base64-encoded in an atom of **Predicate** (default `__base64__`): write it with **Encode**. Its mustache queries are replaced by their answer on the model: for example, `{{= X : person(X) }}` gives the name of each person, one per line.

The text is removed from the output, unless **Keep encoded content** is on; the other atoms are forwarded.

Queries can also give tables, lists, images and QR codes: see the details.

[Open an example](/example/Markdown)

§§§§

#### Example

The input has what was bought, with quantity and price:
```asp
bought("Bread",2,1.8). bought("Olives",1,3.5). bought("Cheese",3,4.2). discount("Cheese").
```
**Search Models** computes the costs, and **Encode** has this text:
```markdown
### Receipt

{{
  #show th(left("Product"), right("Quantity"), right("Price"), right("Cost")).
  #show tr(P,Q,C,{{f"**${T:%.2f}**"}}) : bought(P,Q,C), cost(P,T).
  #show sort(1).
}}

Total: **{{= {{f"${T:%.2f} €"}} : total(T) }}**

You may have a discount next time on:
{{ #show ul(P) : discount(P). }}

The total is \\(\sum_p q_p \cdot c_p\\). Show this code at the till:

{{= qrcode({{f"total ${T:%.2f}"}}) : total(T) }}
```
The result has a table with a row for each product (the last column in bold), the total `19.70 €`, a list, a formula and a QR code.

#### Queries, in brief

- `{{= TERMS : CONDITIONS }}` writes the terms for each answer. `{{ PROGRAM }}` is a program with one or more `#show`.
- In `#show`, `sort(1)` sorts by the first term (`sort(-1)` in descending order), and `separator(", ")` changes what is between the answers (default: a new line).
- `{{f"${X}: ${Y:%.2f}"}}` is a text with values, that can be formatted.

These terms give something special:

| In `#show` | Result |
| --- | --- |
| `th("Name", right("Age"))` | the header of a table; `left`, `center` and `right` align the column |
| `tr(N,A)` | a row of the table |
| `matrix(ROW,COLUMN,VALUE)` | a cell of a table: columns start from 1, row 0 is the header |
| `ul(X)`, `ol(X)` | an item of a list, with a dot or a number |
| `png(B)`, `jpeg(B)`, `gif(B)` | an image, Base64-encoded |
| `qrcode(T)` | a QR code |
| `base64(B)` | the decoded text |
| `json(B,"PATH")` | the values at a JSONPath in a Base64-encoded JSON |
| `tree(ID,...)` | a text built from a tree |

The whole reference is in **Expand Mustache Queries**. The atoms of the model are not shown alone: `tr(1,2)` in the input does nothing, if no query shows it.

#### Formulas, links and code

- Formulas are in LaTeX, with **two** backslashes before the brackets: `\\(x^2\\)` in a line, `\\[x^2\\]` on its own.
- `[text](qrcode)` shows the text as a QR code.
- Blocks of code have a button to copy them.
- HTML tags are not interpreted: they are shown as text.

#### Options

- **Predicate** (default `__base64__`): its atoms contain the text. If a model has more than one, the texts are one below the other.
- **Expand queries again** (default off): expands also the queries that come from other queries.
- **Keep encoded content** (default off): leaves the text in the output.
- **Model numbers** (default off): writes the number of the model above its text.

#### Common mistakes

- `Unknown predicate: ... - Should you try (TERM,)?`: a term such as `f(X)` is taken for one of the special ones. Write `(f(X),)` to print it.
- Equal values are written once, as answers are a set: write `show(V,I)` to have `V` for each `I`.

For tables that can be sorted and filtered, use **Tabulator**; for forms, **SurveyJS**.
