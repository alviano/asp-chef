The **Generate CSV** operation writes a CSV from the facts `__cell__(ROW, COLUMN, VALUE)`.

Rows and columns are numbers from 1; cells without a fact are empty. The CSV is encoded in Base64 in `__base64__("...")`, added to the model. The facts of the cells are dropped, unless **Keep the input** is active; the other atoms are kept.

**The separator is TAB by default**: write `COMMA` for commas, or a character such as `;`.

[Open an example](/example/GenerateCSV)

§§§§

#### Example

With **Separator** `COMMA`, the facts
```asp
__cell__(1,1,"Name"). __cell__(1,2,"Age").
__cell__(2,1,"Alice"). __cell__(2,2,30).
```
give `__base64__("TmFtZSxBZ2UKQWxpY2UsMzA=").`, which is the encoding of
```text
Name,Age
Alice,30
```
To see the text, activate **Decode** in the output of the recipe.

#### From your data to cells

Each row needs a number. A rule can count the elements that come before:
```asp
__cell__(1,1,"Name"). __cell__(1,2,"Age").
row(N,R) :- age(N,_), R = #count{M : age(M,_), M <= N}.
__cell__(R+1,1,N) :- row(N,R).
__cell__(R+1,2,A) :- row(N,R), age(N,A).
```

#### Options

- **Predicate of the cells** (default `__cell__`).
- **Separator** (default `TAB`): `TAB`, `COMMA`, `SPACE` or a character; if it is empty, the values are written one after the other.
- **Predicate for the CSV** (default `__base64__`).
- **Keep the input** (off by default) keeps the facts of the cells.

#### Values

Strings are written without their quotes, and between quotes if they contain the separator. Numbers have all their digits (`2.0` is written `2.0`), and `real("1.5")` is written `1.5`. Other terms are written as in ASP.

#### Common mistakes

- Two values for the same cell: only the last one is written, without a message.
- A row or a column that is 0 or not a number stops the recipe with an error that does not tell which one: `Cannot read properties of undefined`.
- Atoms of the predicate with other than 3 arguments stop the recipe: `expecting 3 arguments`.

**Parse CSV** does the opposite.
