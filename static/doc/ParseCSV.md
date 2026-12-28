The **Parse CSV** operation gives a fact `__cell__(ROW, COLUMN, VALUE)` for each cell of a CSV.

The CSV is in atoms `__base64__("...")`, e.g., from **Encode** or **GitHub**, or in the input of the recipe with **Encode** active. Rows and columns are numbered from 1, and the header is row 1, as any other row.

**The separator is TAB by default**: write `COMMA` for commas, or a character such as `;`. Numbers become numbers, also decimals; everything else is a string.

[Open an example](/example/ParseCSV)

§§§§

#### Example

With **Separator** `COMMA`, the text
```text
name,age,share
Anna,30,50%
"Rossi, Bruno",,12.5
```
gives
```asp
__cell__(1,1,"name").
__cell__(1,2,"age").
__cell__(1,3,"share").
__cell__(2,1,"Anna").
__cell__(2,2,30).
__cell__(2,3,0.5).
__cell__(3,1,"Rossi, Bruno").
__cell__(3,3,12.5).
```
Empty cells, as the age in row 3, give no fact.

#### Values

- Integers are integers: also `007`, that gives `7`, and `1e3`, that gives `1000`.
- Numbers with a point are decimals: `3.14`, and `341.0`, which stays `341.0`.
- Percentages are decimals: `50%` is `0.5`, and `100%` is `1.0`.
- Everything else is a string, also dates and `TRUE`.

Decimals work in comparisons, `#sum` and `#minimize`. `341.0` and `341` are different terms, even if none is greater than the other: use `@int(V)` to join a decimal with an integer. (In version 1, decimals were `real("3.14")`.)

#### Use the header

These rules, in a **Search Models** below, replace the number of the column with its name:
```asp
value(Row, Name, V) :- __cell__(1, C, Name), __cell__(Row, C, V), Row > 1.
```
and these give facts with the names that you want:
```asp
person(N, A) :- __cell__(R, 1, N), __cell__(R, 2, A), R > 1.
```
The last rule skips the rows without an age.

#### Options

- **Decode predicate** (default `__base64__`): the predicate with the CSV.
- **Separator** (default `TAB`): `TAB`, `COMMA`, `SPACE` or a character. If it is empty, each character is a cell: useful for mazes and puzzles.
- **Predicate for the cells** (default `__cell__`): change it to read more than one CSV.
- **Keep encoded content** (off by default) keeps the encoded CSV in the output.

#### Common mistakes

If all the facts have column 1, and their value is a whole line, the separator is wrong.

**Generate CSV** does the opposite.
