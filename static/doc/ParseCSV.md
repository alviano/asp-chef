The **Parse CSV** operation maps CSV content to facts.

The CSV content is read from atoms of the form `__base64__(CONTENT)`, where `CONTENT` is Base64-encoded.
Each value `v` in row `r` and column `c` is mapped to fact `__cell__(r,c,v).`

The names of the predicates `__base64__` and `__cell__`, and the separator (TAB by default), can be specified in the recipe.

§§§§

This operation is used to transform comma-separated data into a format that ASP can reason about.

#### How it works

The operation processes each model in the input separately.
Every atom of the **Decode predicate** (default `__base64__`) is expected to contain the CSV text, Base64-encoded (as produced by **Encode Input** or **GitHub**).
1. The content is decoded and parsed as a CSV (quoting supported).
2. For each cell, it generates a fact of the **Predicate for the cells** (default `__cell__`):
   - **Row Index**: The 1-based index of the row.
   - **Column Index**: The 1-based index of the column.
   - **Value**: The content of the cell.

Other atoms in the model are kept; the encoded atom is removed, unless **Keep encoded content** is enabled.

Integers are represented as integers, and numbers with digits after the point as decimals, with all their digits: `3.14` gives `3.14`, and `341.0` gives `341.0`.
Percentages are decimals too: `50%` gives `0.5`, and `100%` gives `1.0`.
Everything else is a quoted string.

Decimals can be used in rules as any other number, also in `#sum` and `#minimize`:
```asp
hot(Row) :- __cell__(Row, 2, T), T > 21.5.
total(S) :- S = #sum{V,Row : __cell__(Row, 3, V)}.
```
`341.0` and `341` are different terms, even if none is greater than the other: use `@int(V)` to join a decimal with an integer.
(In version 1 of ASP Chef, decimals were given as `real("3.14")`.)

#### Separator

The **Separator** option (default `TAB`) can be `TAB`, `SPACE`, `COMMA`, or any custom string (e.g., `;`).
If the separator is empty, every character of a line is a cell (useful for grids, e.g., mazes or puzzles).

#### Using with Header Rows

If your CSV has a header row, you can write ASP rules to name the columns:
```asp
column_name(C, Name) :- __cell__(1, C, Name).
value(Row, Name, V) :- column_name(C, Name), __cell__(Row, C, V), Row > 1.
```

#### Workflow: External Data Loading

1.  **GitHub**: Fetch a `.csv` file from a repository.
2.  **Parse CSV**: Turn the CSV text into a set of `__cell__` facts.
3.  **Search Models**: Use rules to map the generic cell facts into your domain predicates (e.g., `student(ID, Grade)`).
4.  **Table**: Visualize the original data and your inferences side-by-side.

#### Predicate Customization

You can change the name of the ternary predicate (option **Predicate for the cells**, default: `__cell__`) if you want to distinguish between multiple CSV files parsed within the same model.

