The **Markdown** operation shows the Markdown content in each model in input, Base64-encoded in atoms of the predicate `__base64__` (it can be specified in the recipe). LaTeX math expressions are supported; e.g., `\\(x = 4\\)` or `\\[x = 4\\]`.

Models can be queried with the mustache syntax 
`{{ program with #show directives }}`
(or `{{= (terms) : conjunctive_query }}` as a shortcut for `{{ #show (terms) : conjunctive_query. }}`).

Output can be ordered via the variadic predicate `sort`, specifying the indices of the terms to use (positive for ascending, negative for descending).

The separator of the obtained substitutions can be specified with `separator("\n")`. Similarly, `term_separator/1`, `prefix/1` and `suffix/1` can be used to customize the print of each obtained substitution.

In the output of mustache queries, tables can be specified by the variadic predicates `th` and `tr`. Alignment of columns (by default left) can be specified in `th` by terms `left("column header")`, `center("col")`, `right("col")`. Alternatively, `matrix/3` can be used to produce a table by specifying values for each cell. Row 0 can be used to provide header cells. Columns are indexed by 1.

Ordered and unordered lists can be specified by the variadic predicates `ol` and `ul`.

Predicates `png/1`, `gif/1` and `jpeg/1` can be used to show a Base64-encoded image.

Predicate `base64/1` decodes Base64-encoded content.

Predicate `qrcode/1` (and links `[...](qrcode)`) are shown as QR-codes.

Predicate `json/2` extracts content from Base64-encoded JSON via a JSONPath expression, and `json/3` maps it to facts of the given predicate. Predicate `tree/2` builds a tree from `node/2` and `link/2` terms (see below).

The input is echoed in output, except for the atoms with the Markdown content (they are echoed too if **Keep encoded content** is enabled).

§§§§

This operation is the primary way to create human-readable reports and rich interactive dashboards directly from your ASP models.

#### Mustache Templates

You can embed logic queries inside your Markdown using simple double-brace syntax.

**Example: Enumerating facts**
If your model contains `person("Alice")` and `person("Bob")`:
```markdown
### List of Users
{{= X : person(X) }}
```
*Result:*
### List of Users
Alice
Bob

#### Building Tables

Use the `th` and `tr` predicates in the output of a mustache query to build complex tables (atoms of the model are not rendered as tables by themselves).

**Example: Employee Table**
If your model contains `person("Alice", 30)` and `person("Bob", 25)`:
```markdown
{{ #show th(left("Name"), center("Age")). #show tr(N, A) : person(N, A). }}
```
The **Markdown** ingredient will render the output of the query as a formatted table.

#### Trees and JSON

- **Trees**: `tree(ID, node(N, "text"))` defines the text of node `N` of tree `ID`, and `tree(ID, link(P, C))` makes `C` a child of `P`. An atom `tree(ID, root(N))` prints the tree rooted at `N`: the children of each node replace `{CHILDREN}` in its text, separated by `", "`. The placeholder and the separator can be changed by adding terms `children_on("...")` and `separator("...")` to the `root` atom, e.g., `tree(t, root(1), children_on("$"), separator("; "))`.
- **JSON**: `json(BASE64, "JSONPATH")` prints the result of the JSONPath expression (each element, if it is an array) on the Base64-encoded JSON; `json(BASE64, "JSONPATH", p)` prints facts `p(VALUE).` instead.

#### Dynamic Images and QR Codes

- **Images**: If you have a Base64-encoded image in your model (e.g., from an external fetch), wrap it in `png(BASE64)`, `gif(BASE64)`, or `jpeg(BASE64)` to display it.
- **QR Codes**: Any text wrapped in `qrcode("text")` will be rendered as a QR code. Markdown links can also use this feature: `[My Secret](qrcode)`.

#### Options

- **Predicate** (default `__base64__`): the predicate with the Base64-encoded Markdown content.
- **Expand queries again** (default off): expand mustache queries repeatedly, as long as the content contains mustache queries (so, queries can produce other queries).
- **Keep encoded content** (default off): keep the atoms with the Markdown content in the output.
- **Model numbers** (default off): show the index of each model above its content.

#### Math and Formatting

Standard Markdown formatting (bold, italics, links) works normally. For mathematical formulas, use LaTeX syntax enclosed in backslashes and parentheses/brackets.

