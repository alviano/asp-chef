The **Tabulator** operation shows interactive tables from the atoms of each model: columns can be sorted and filtered, and the data downloaded, with the Tabulator library.

The configuration is the object given to Tabulator, with `data` and `columns`,, Base64-encoded in an atom of **Predicate** (default `__tab__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

The configuration is removed from the output, unless **Keep encoded content** is on; the other atoms are forwarded.

To look at the atoms as they are, **Table** needs no configuration.

[Open an example](/example/Tabulator)

§§§§

#### Example

The input has the results of some matches. **Search Models** gives atoms such as `row("Lions",3,7,3)`: team, games, points, difference of goals. This content in **Encode**, with predicate `__tab__`, shows them:
```javascript
{{+ separator(", ") }}
{
  data: [
    {{= {{f"{ team: '${T}', games: ${G}, points: ${P}, difference: ${D} }"}} : row(T,G,P,D) }}
  ],
  layout: "fitColumns",
  initialSort: [{ column: "difference", dir: "desc" }, { column: "points", dir: "desc" }],
  columns: [
    { title: "Team", field: "team", headerFilter: "input" },
    { title: "Games", field: "games", hozAlign: "right" },
    { title: "Points", field: "points", hozAlign: "right", formatter: "progress", formatterParams: { min: 0, max: 9, legend: true } },
    { title: "Goal difference", field: "difference", hozAlign: "right" },
  ],
  download: [
    { label: "Download CSV", format: "csv", filename: "league.csv", color: "success" },
    { label: "Download Excel", format: "xlsx", filename: "league.xlsx" },
  ],
}
```
The query writes a row for each atom, with a comma between them. The queries are described in **Expand Mustache Queries**.

#### Columns

Each column has a `title` and the `field` of the data that it shows. Other properties are `width`, `hozAlign`, `sorter` (`"string"`, `"number"`, `"date"`...), `formatter` (`"progress"`, `"star"`, `"tickCross"`, `"html"`...) and `headerFilter` (`"input"` gives a box to filter the rows). All of them are in https://tabulator.info/docs/6.3/columns.

With `autoColumns: true` in place of `columns`, there is a column for each field.

#### Buttons to download

`download` is a property of ASP Chef: a list of buttons above the table.

- `format` (default `csv`): `csv`, `json`, `xlsx`, `pdf` or `html`.
- `label`: the text of the button (default `Download` and the format).
- `filename`: default `data.` and the format.
- `color` (default `secondary`): `primary`, `success`, `warning`...
- `options`: an object for the format, such as `{ delimiter: ";" }` for `csv`.

#### Options

- **Predicate** (default `__tab__`): its atoms contain the configuration.
- **Expand queries again** (default off): expands also the queries that come from other queries.
- **Keep encoded content** (default off): leaves the configuration in the output.
- **Model numbers** (default off): writes the number of the model above its tables.

#### Common mistakes

- `In the JSON, after its queries`: the text is not a valid JSON when the queries are replaced. Texts need quotes, as `'${T}'`; if a text has a `'`, use `"` around it.
- To download the data without showing them, use **Generate CSV**.
