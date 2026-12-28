The **@vis.js/Graph2d** operation draws values over time, as lines, areas or bars, from the atoms of each model, with the vis.js library.

The configuration is the object given to vis.js, with `items`, `groups` and `options`,, Base64-encoded in an atom of **Predicate** (default `__vis__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

Each item has a date `x`, a value `y`, and a `group`. Drag to move in time, and use the wheel to zoom.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded.

[Open an example](/example/@vis.js/Graph2d)

§§§§

#### Example

The input has the level of a reservoir at some dates:
```asp
level("2026-05-01",82). level("2026-05-08",79). level("2026-05-15",71). level("2026-05-22",74). level("2026-05-29",66). level("2026-06-05",58). level("2026-06-12",61).
alarm(60).
```
This content in **Encode**, with predicate `__vis__`, gives an area, and a line for the alarm:
```javascript
{{+ separator(", ") }}
{
  groups: [
    { id: "level", content: "Level (%)" },
    { id: "alarm", content: "Alarm", options: { drawPoints: false, shaded: false } },
  ],
  items: [
    {{= {{f"{ x: '${DAY}', y: ${L}, group: 'level' }"}} : level(DAY,L) }},
    {{= {{f"{ x: '${DAY}', y: ${A}, group: 'alarm' }"}} : level(DAY,_), alarm(A) }}
  ],
  options: {
    legend: { left: { position: "top-right" } },
    shaded: true,
    dataAxis: { left: { range: { min: 0, max: 100 } } },
    start: "2026-04-28",
    end: "2026-06-15",
    height: 360,
  },
}
```
Each query writes an object for each atom, with a comma between them. Between two queries there is a comma too. The queries are described in **Expand Mustache Queries**.

#### Bars

For bars side by side, write in `options`:
```javascript
style: "bar",
barChart: { width: 50, align: "center", sideBySide: true },
```

#### Settings

- `start` and `end`: the dates in view at first.
- `dataAxis.left.range`: the least and greatest `y`.
- `height`: in pixels.
- `legend`: `true`, or its position.

All of them are in https://visjs.github.io/vis-timeline/docs/graph2d/. `x` must be a date: for values that are not over time, use **Chart.js** or **Billboard.js**.

#### Options

- **Predicate** (default `__vis__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its charts.
