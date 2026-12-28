The **Chart.js** operation draws charts from the atoms of each model: bars, lines, pies, points and more, with the Chart.js library.

The configuration is the object given to Chart.js, Base64-encoded in an atom of **Predicate** (default `__chart__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded. Types and settings are in https://www.chartjs.org/docs/latest/.

[Open an example](/example/Chart.js)

§§§§

#### Example

The input has the expenses of some months:
```asp
expense("January",rent,700). expense("January",food,310). expense("January",travel,45).
expense("February",rent,700). expense("February",food,280). expense("February",travel,190).
expense("March",rent,700). expense("March",food,335). expense("March",travel,80).
month(1,"January"). month(2,"February"). month(3,"March").
```
This content in **Encode**, with predicate `__chart__`, gives a bar for each month:
```javascript
{{+ separator(", ") }}
{{+ sort(2) }}
{
  type: "bar",
  data: {
    labels: [{{= show({{f"'${M}'"}}, I) : month(I,M) }}],
    datasets: [
      { label: "Rent",   data: [{{= show(V,I) : expense(M,rent,V), month(I,M) }}] },
      { label: "Food",   data: [{{= show(V,I) : expense(M,food,V), month(I,M) }}] },
      { label: "Travel", data: [{{= show(V,I) : expense(M,travel,V), month(I,M) }}] },
    ],
  },
  options: {
    aspectRatio: 2.5,
    scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
  },
}
```
The first two lines are for all the queries: a comma between values, and the order given by the second term. The query of the first dataset becomes `700, 700, 700`: without `show(V,I)`, it would be `700`, as equal values are written once.

The queries are described in **Expand Mustache Queries**.

#### Points and tooltips

Functions are not possible in JSON. For the texts of tooltips, write the name of a property of the points in place of the function. For example, with
```asp
point(-10,0,"foo"). point(0,10,"bar"). point(0.5,5.5,"buzz").
```
this content shows the names when the pointer is on a point:
```javascript
{{+ separator(", ") }}
{
  type: "scatter",
  data: {
    datasets: [{
      label: "Points",
      data: [{{= {{f"{ x: ${X}, y: ${Y}, name: '${L}' }"}} : point(X,Y,L) }}],
    }],
  },
  options: { plugins: { tooltip: { callbacks: { label: "name" } } } },
}
```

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

The chart is as wide as the ingredient; `options.aspectRatio` changes its height (default 2: half of the width; 1 for round charts). For other libraries, see **Billboard.js** and **Vega**.
