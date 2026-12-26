The **Generate CSV** operation maps facts to a CSV content.

Each fact `__cell__(r,c,v)` provides the value `v` of the cell in row `r` and column `c`; the resulting CSV content is Base64-encoded in predicate `__base64__`.

The names of the predicates can be specified in the recipe.

§§§§

This operation is useful when you want to output data in a structured tabular format (CSV) from a set of facts.

#### How it works

The operation takes all facts matching the `input_predicate` (default: `__cell__`).
Each fact must be of arity 3: `__cell__(row, col, value)`.
- `row` and `col` must be integers (1-based).
- `value` is any term. Numbers are written with all their digits, also decimals (`2.0` is written as `2.0`), and `real("1.5")` as `1.5`.

It then organizes these values into a grid and generates a CSV string.

#### Configuration

*   **Separator:** Choose between `TAB` (the default), `COMMA`, `SPACE`, or a custom character (like `;`).
*   **Predicate for the CSV:** The resulting CSV string is Base64-encoded and wrapped in this predicate (default: `__base64__`).
*   **Keep the input:** If true (default false), the `__cell__` facts are kept in the output model; otherwise, they are removed. The other facts of the model are always kept, and the newly generated Base64 fact is added.

#### Example

Input model:
```asp
__cell__(1, 1, "Name").
__cell__(1, 2, "Age").
__cell__(2, 1, "Alice").
__cell__(2, 2, 30).
```

With `separator` set to `,` and `encode_predicate` set to `csv_data`, the output will be:
```asp
csv_data("TmFtZSxBZ2UKQWxpY2UsMzA=").
```
(where `TmFtZSxBZ2UKQWxpY2UsMzA=` is the Base64 encoding of `Name,Age\nAlice,30`).

