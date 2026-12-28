**Deprecated**: use **Tabulator**. Recipes that have this operation still work.

The **@deprecated/Tabulator** operation shows a table for each model, made with [Tabulator](https://tabulator.info/), from atoms `__tab__(...)`:
- `__tab__((VALUE, ...))`: a row;
- `__tab__(column(INDEX, KEY(VALUE), ...))`, or `col`: the options of a column, from 1;
- `__tab__(config(KEY(VALUE), ...))`: the options of the table.

The input is forwarded, without these atoms unless **Echo** is on. **Model Index** shows the number of the model above its table.

§§§§

Values can be double-quoted strings, numbers or functions.
Some have a special meaning:
- `true`, `false`, `null` and `undefined` are those of JavaScript;
- `json(TEXT)`: the text is read as JSON (its double quotes must be escaped);
- `json'(TEXT)`: the same, but the text has single quotes in place of double quotes.

#### Example
```asp
__tab__(config(
  rowHeader(undefined)  % disable row indices
)).

__tab__(column(1,
  title("Person"),
  sorter(string),
  hozAlign(right),
  width(200)
)).
__tab__(column(2,
  title("Age"),
  sorter(number),
  hozAlign(right),
  headerSort(false)  % disable sort by age
)).

person(alice, 25).
person(bob, 30).
person(carol, 22).

__tab__((Name,Age)) :- person(Name, Age).
```
