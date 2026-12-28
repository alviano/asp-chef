The **@vis.js/Graph3d** operation draws points `x`, `y`, `z` as a surface, bars or dots in three dimensions, from the atoms of each model, with the vis.js library.

The configuration is the object given to vis.js, with `data` and `options`,, Base64-encoded in an atom of **Predicate** (default `__vis__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

Drag to turn the chart, and use the wheel to zoom.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded.

[Open an example](/example/@vis.js/Graph3d)

§§§§

#### Example

With the input `size(10).`, this content in **Encode**, with predicate `__vis__`, draws a hill:
```javascript
{{+ separator(", ") }}
{
  data: [
    {{= {{f"{ x: ${X}, y: ${Y}, z: ${Z} }"}} : size(N), X = 0..N, Y = 0..N, Z = X*(N-X) * Y*(N-Y) / 25 }}
  ],
  options: {
    width: "100%",
    height: "450px",
    style: "surface",
    showGrid: true,
    showPerspective: true,
    keepAspectRatio: true,
    verticalRatio: 0.5,
    cameraPosition: { horizontal: 0.8, vertical: 0.4, distance: 2.1 },
  },
}
```
The query computes the points, and writes an object for each one, with a comma between them. If the points are in the model, for example in atoms `point(X,Y,Z)`, the query is
```javascript
{{= {{f"{ x: ${X}, y: ${Y}, z: ${Z} }"}} : point(X,Y,Z) }}
```
Values can be decimals, such as `4.25`. The queries are described in **Expand Mustache Queries**.

#### Settings

- `style`: `"surface"`, `"grid"`, `"bar"`, `"bar-color"`, `"bar-size"`, `"dot"`, `"dot-line"`, `"dot-color"`, `"dot-size"` or `"line"`. A surface needs a point for each pair of `x` and `y`.
- `width` and `height`: strings with the unit, such as `"100%"` and `"450px"`.
- `cameraPosition`: `horizontal` and `vertical` angles (radians), and `distance`. If the chart is cut, increase the distance.
- `verticalRatio`: the height of the chart, compared to its base.
- `xLabel`, `yLabel`, `zLabel`: names of the axes.

All of them are in https://visjs.github.io/vis-graph3d/docs/graph3d/.

#### Options

- **Predicate** (default `__vis__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its charts.
