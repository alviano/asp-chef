The **Vega** operation draws charts from the atoms of each model, described in every part (scales, axes, marks) with the Vega library.

The configuration is the object given to Vega (a _Vega specification_), Base64-encoded in an atom of **Predicate** (default `__chart__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded. There are examples in https://vega.github.io/vega/examples/. For common charts, **Chart.js** and **Billboard.js** need less text.

[Open an example](/example/Vega)

§§§§

#### Example

The input has the days and the hours, and **Search Models** gives atoms such as `people("Mon",9,14)`:
```asp
% some numbers to show: people in the library, for each day and hour
people(D,H,12 + (D*17 + H*H*5) \ 60) :- day(D,_), hour(H).
#show.
#show people(Name,H,P) : people(D,H,P), day(D,Name).
```
This content in **Encode**, with predicate `__chart__`, gives a map with a colour for each day and hour:
```javascript
{{+ separator(", ") }}
{
  width: 420, height: 220, padding: 5,
  data: [{
    name: "table",
    values: [{{= {{f"{day: '${D}', hour: ${H}, people: ${P}}"}} : people(D,H,P) }}],
  }],
  scales: [
    { name: "x", type: "band", domain: { data: "table", field: "hour", sort: true }, range: "width", padding: 0.05 },
    { name: "y", type: "band", domain: ["Mon", "Tue", "Wed", "Thu", "Fri"], range: "height", padding: 0.05 },
    { name: "color", type: "linear", domain: { data: "table", field: "people" }, range: { scheme: "blues" }, zero: true },
  ],
  axes: [
    { orient: "bottom", scale: "x", title: "Hour" },
    { orient: "left", scale: "y" },
  ],
  legends: [{ fill: "color", title: "People" }],
  marks: [{
    type: "rect",
    from: { data: "table" },
    encode: { enter: {
      x: { scale: "x", field: "hour" }, width: { scale: "x", band: 1 },
      y: { scale: "y", field: "day" }, height: { scale: "y", band: 1 },
      fill: { scale: "color", field: "people" },
      tooltip: { signal: "datum.people + ' people'" },
    } },
  }],
}
```
The query writes an object for each atom, with a comma between them. The queries are described in **Expand Mustache Queries**.

#### From the examples of the site

Copy the specification in **Encode**, and replace the `values` of its data with a query. The examples with data in a file (`"url": "data/..."`) work too: the files are taken from `https://vega.github.io/vega/`. Another address can be given with `baseURL`, a property of ASP Chef beside `width` and `height`.

The specification must be of Vega: those of Vega-Lite (with `mark` and `encoding`) draw nothing, without an error.

#### Options

- **Predicate** (default `__chart__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its charts.

#### Common mistakes

- `In the JSON, after its queries`: the text is not a valid JSON when the queries are replaced. To see it, put **Expand Mustache Queries** and **Output Encoded Content**, on the predicate `__chart__`, in place of this ingredient.
- Texts and names with spaces need quotes: `'${D}'`, not `${D}`.
- The chart has the size in `width` and `height`: it does not follow the size of the ingredient.
