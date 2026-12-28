The **Billboard.js** operation draws charts from the atoms of each model: lines, bars, areas, pies, gauges and combinations of them, with the billboard.js library.

The configuration is the object given to `bb.generate`, without `bindto`,, Base64-encoded in an atom of **Predicate** (default `__chart__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded. For types and settings, see https://naver.github.io/billboard.js/demo/.

[Open an example](/example/Billboard.js)

§§§§

#### Example

The input has day, temperature and rain:
```asp
weather(1,18,0). weather(2,19,2). weather(3,15,14). weather(4,14,9). weather(5,17,1). weather(6,20,0). weather(7,21,0).
```
This content in **Encode**, with predicate `__chart__`, gives a line and bars:
```javascript
{{+ separator(", ") }}
{{+ sort(2) }}
{
  data: {
    x: "day",
    columns: [
      ["day", {{= show(D,D) : weather(D,_,_) }}],
      ["Temperature (°C)", {{= show(T,D) : weather(D,T,_) }}],
      ["Rain (mm)", {{= show(R,D) : weather(D,_,R) }}],
    ],
    type: "bar",
    types: { "Temperature (°C)": "spline" },
  },
  axis: { x: { label: "Day of the week" } },
}
```
Each column begins with its name. The first two lines are for all the queries: a comma between values, and the order given by the second term. `show(R,D)` writes `R` for each `D`, also if two days have the same rain.

The queries are described in **Expand Mustache Queries**.

Types are strings: write `"spline"` where the examples of the site have `spline()`. Functions are not possible in JSON.

#### A column for each value

If the number of columns depends on the data, a query can write the other queries. With
```asp
sales(north,1,30). sales(north,2,45). sales(north,3,30).
sales(south,1,20). sales(south,2,25). sales(south,3,60).
```
and **Multi-Stage** on, this content gives a line for each area:
```javascript
{{+ separator(", ") }}
{{+ sort(2) }}
{
  data: {
    columns: [
      {{= {{f"['${A}', {{= show(V,M) : sales(${A},M,V) }}]"}} : sales(A,_,_) }}
    ],
    type: "line",
  },
}
```
The first stage gives `['north', {{= show(V,M) : sales(north,M,V) }}]` and the same for `south`; the second one replaces the inner queries.

#### Options

- **Predicate** (default `__chart__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its charts.

#### Common mistakes

- A value is missing: the answers to a query are a set, so equal values are written once. Write `show(V,I)` in place of `V`, to have one value for each `I`.
- The values are in the wrong order: atoms have no order. Add `sort(2)`, to sort by the second term.
- `In the JSON, after its queries`: the text is not a valid JSON when the queries are replaced. To see it, put **Expand Mustache Queries** and **Output Encoded Content**, on the predicate `__chart__`, in place of this ingredient.
- Nothing is drawn: is **Predicate** the same in **Encode**?

For other libraries, see **Chart.js** and **Vega**.
