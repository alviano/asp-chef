The **Graph** operation draws a graph described by atoms, with nodes and links.

The atoms are written with **Search Models** before this ingredient:
```asp
__graph__(link(X,Y)) :- edge(X,Y).
__graph__(node(X), label(X), color(red)) :- start(X).
```
After the first term there are the properties, in any order. A node that is only in links is drawn with its name.

Only the first model is shown: add **Select Model** to choose another one. The atoms of the graph are removed from the output, unless **Keep the description** is on.

[Open an example](/example/Graph)

§§§§

#### Example

The input has some people, and who are rivals:
```asp
person("Ada"). person("Bruno"). person("Carla"). person("Dario"). person("Elena"). person("Fabio").
rivals("Ada","Bruno"). rivals("Bruno","Carla"). rivals("Carla","Dario"). rivals("Dario","Elena"). rivals("Elena","Fabio"). rivals("Ada","Fabio").
```
**Search Models** makes two teams, and describes the graph:
```asp
% each person is in one team, and rivals are not together
{team(X,(1;2))} = 1 :- person(X).
:- rivals(X,Y), team(X,T), team(Y,T).
team("Ada",1).

% what to draw
color(1,lightskyblue). color(2,orange).
__graph__(defaults, node_radius(30), node_font("14px sans-serif"), undirected).
__graph__(node(X), label(X), color(C)) :- team(X,T), color(T,C).
__graph__(link(X,Y)) :- rivals(X,Y).

#show team/2.
#show __graph__/1.
#show __graph__/3.
#show __graph__/4.
```
The names of colours are those of CSS. For other colours use a string, such as `color("#4488cc")`.

#### Nodes: `node(ID)`

- `label(TEXT)`: without it, a node with a `node` atom has no text. `label(none)` removes it.
- `color(COLOR)` (default `lightgray`) and `text_color(COLOR)` (default `black`).
- `radius(N)`: default 20.
- `shape(circle)` (default), `shape(square)`, or a polygon given by its points, from the centre of the node: `shape(0,-20, 20,20, -20,20)` is a triangle.
- `font("14px sans-serif")`: default `"8px monospace"`.
- `image(URL)`: a picture over the node.
- `opacity(N)`: from 0 to 100 (default).
- `fx(X)` and `fy(Y)`: a fixed position, in pixels from the top left corner.
- `undraggable`: the node cannot be moved with the mouse. `draggable` is the default.

#### Links: `link(SOURCE,TARGET)`

- `directed` (default, with an arrow) or `undirected`.
- `label(TEXT)`: small, along the link. Use the wheel of the mouse to zoom and read it.
- `color(COLOR)` (default `darkgrey`), `text_color(COLOR)` (default `white`) and `opacity(N)`.

The properties of a node, or of a link, can be in more than one atom. An unknown property gives a warning.

#### Properties of all nodes and links: `defaults`

```asp
__graph__(defaults, node_radius(15), node_color(orange), undirected).
```
The names begin with `node_` or `link_`: `node_color`, `node_text_color`, `node_font`, `node_radius`, `node_shape` (`circle` or `square`), `node_undraggable`, `link_color`, `link_text_color` (a string, as `"black"`), and `directed` or `undirected`. Images, polygons and opacity must be written in each node or link.

#### Search and positions

- **Search** highlights the nodes and links whose label matches a regular expression. **Color of found nodes** (default `yellow`) and **Text of found nodes** (default `red`) are the colours.
- Nodes can be moved with the mouse. To keep their positions, turn on **Copy positions** and drag a node: atoms such as `__graph__(node(a), fx(120), fy(80)).` are copied, for all nodes. Paste them in the rules.
- The height (default 500 pixels) changes by dragging the line below the graph.

**Predicate** (default `__graph__`) is the name of the atoms.

#### Common mistakes

- `has no atoms __graph__: there is nothing to show`: a `#show` in **Search Models** hides them. As atoms have 1, 2, 3 or more terms, there must be a `#show` for each number of terms.
- A link from a node to itself is not drawn well.

For levels, curved links and other styles, use **@vis.js/Network**.
