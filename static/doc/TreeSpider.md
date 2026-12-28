The **TreeSpider** operation draws trees of people or things from the atoms of each model, as the chart of an organization, with the TreeSpider library.

The configuration is the object given to TreeSpider, Base64-encoded in an atom of **Predicate** (default `__tree__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

The nodes are in `tree_data`, with `id`, `parentId`, `name`, `role` and `location`. Only one node, the root, has `parentId: null`.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded.

[Open an example](/example/TreeSpider)

§§§§

#### Example

The input has id, id of the head, name and role:
```asp
staff(1,null,"Marta Greco","Owner").
staff(2,1,"Luca Serra","Chef").
staff(3,1,"Nadia Ferri","Head waiter").
staff(4,2,"Omar Conti","Sous-chef").
staff(5,2,"Rita Villa","Pastry chef").
staff(6,3,"Ivo Longo","Waiter").
```
This content in **Encode**, with predicate `__tree__`, gives the tree:
```javascript
{{+ separator(", ") }}
{
  tree_data: [
    {{= {{f"{
      id: '${ID}', parentId: ${HEAD}, name: '${NAME}', role: '${ROLE}', location: ''
    }"}} : staff(ID, HEAD, NAME, ROLE) }}
  ],
  tree_type: "hSpider",
  tree_level_step: 3,
  backgroundPattern: "none",
  width: "100%",
  height: "560px",
}
```
The query writes an object for each atom, with a comma between them. The queries are described in **Expand Mustache Queries**.

#### Settings of the tree

- `tree_type`: `"default"`, `"cellar"` (the root is at the bottom), `"goldenRod"`, `"hSpider"` (from left to right), `"hSpiderWalk"`, `"radialSpiderLeg"` or `"vSpiderWalk"`.
- `chart_head_type`: the shape of nodes, `"default"`, `"landscape"` or `"rounded"`.
- `tree_level_step` (default 2): how many levels are open at first. The others open with a click on the circle of a node.
- `backgroundPattern`: `"none"`, `"default"`, `"blurry"`, `"leaves"` and others.
- `color_range`: a list of colours, such as `["orange", "purple"]`.
- `width` and `height`: for example `"100%"` and `"560px"`.

Each node can have an `image` (an address) too. The whole list is in https://paulosabayomi.github.io/treespider-doc/docs/basic-usage.

#### Options

- **Predicate** (default `__tree__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its trees.

For a graph that is not a tree, use **Graph** or **@vis.js/Network**.
