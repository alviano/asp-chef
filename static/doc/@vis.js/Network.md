The **@vis.js/Network** operation draws a graph from the atoms of each model, with nodes that can be moved and many styles, with the vis.js library.

The configuration is the object given to vis.js, with `data` (`nodes` and `edges`) and `options`,, Base64-encoded in an atom of **Predicate** (default `__vis__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

The configuration is removed from the output, unless **Keep encoded content** is on; the other atoms are forwarded.

For a simple graph, **Graph** needs only atoms, without JSON.

[Open an example](/example/@vis.js/Network)

§§§§

#### Example

The input has courses with their year, and which one comes before another:
```asp
course("Calculus",1). course("Programming",1). course("Logic",1). course("Algorithms",2). course("Statistics",2). course("Databases",2). course("Artificial intelligence",3). course("Machine learning",3).
before("Programming","Algorithms"). before("Programming","Databases"). before("Calculus","Statistics"). before("Logic","Databases"). before("Logic","Artificial intelligence"). before("Algorithms","Artificial intelligence"). before("Statistics","Machine learning"). before("Algorithms","Machine learning").
```
This content in **Encode**, with predicate `__vis__`, gives a graph from left to right:
```javascript
{{+ separator(", ") }}
{
  data: {
    nodes: [
      {{= {{f"{ id: '${C}', label: '${C}', level: ${YEAR}, group: ${YEAR} }"}} : course(C,YEAR) }}
    ],
    edges: [
      {{= {{f"{ from: '${A}', to: '${B}' }"}} : before(A,B) }}
    ],
  },
  options: {
    nodes: { shape: "box", margin: 10, font: { size: 18 } },
    edges: { arrows: "to" },
    layout: { hierarchical: { direction: "LR", levelSeparation: 260 } },
    physics: false,
  },
}
```
Each query writes an object for each atom, with a comma between them. The nodes of the same `group` have the same colour. The queries are described in **Expand Mustache Queries**.

#### Settings

- `layout.hierarchical`: puts the nodes in levels, given by `level`, or found from the edges if no node has it. Without it, the nodes find their place as if edges were springs.
- `physics`: with `false`, the nodes stay where they are put.
- `edges.arrows`: `"to"`, `"from"` or `"to, from"`. Without it, edges have no arrow.
- `nodes.shape`: `"ellipse"` (default), `"box"`, `"circle"`, `"dot"`, `"image"` and others.

All of them are in https://visjs.github.io/vis-network/docs/network/.

The height (default 500 pixels) changes by dragging the line below the graph.

#### Options

- **Predicate** (default `__vis__`): its atoms contain the configuration.
- **Expand queries again** (default off): expands also the queries that come from other queries.
- **Keep encoded content** (default off): leaves the configuration in the output.
- **Model numbers** (default off): writes the number of the model above its graphs.

#### Common mistakes

- An edge is missing: its `from` or `to` is not the `id` of a node. There is no error.
- `Cannot add item: item with id 1 already exists`: two atoms give nodes with the same `id`.
