The **Fabric.js** operation draws shapes and texts at given positions, from the atoms of each model: boards, maps, puzzles and plans, with the Fabric.js library.

The configuration is the object given to Fabric.js, with a list of `objects`,, Base64-encoded in an atom of **Predicate** (default `__json__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

Mind that `left` and `top` are the position of the centre of an object, not of its corner.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded.

[Open an example](/example/Fabric.js)

§§§§

#### Example

**Search Models** puts six queens on a board, from the input `size(6).`:
```asp
{queen(X,Y) : Y = 1..N} = 1 :- X = 1..N, size(N).
:- queen(X,Y), queen(X',Y), X < X'.
:- queen(X,Y), queen(X',Y'), X < X', |X-X'| = |Y-Y'|.
```
This content in **Encode**, with predicate `__json__`, draws the squares and the queens:
```javascript
{{+ separator(", ") }}
{
  objects: [
    {{= {{f"{
      type: rect, left: ${X*50}, top: ${Y*50}, width: 50, height: 50, fill: beige, selectable: false
    }"}} : size(N), X = 1..N, Y = 1..N, (X+Y) \ 2 = 0 }},
    {{= {{f"{
      type: rect, left: ${X*50}, top: ${Y*50}, width: 50, height: 50, fill: tan, selectable: false
    }"}} : size(N), X = 1..N, Y = 1..N, (X+Y) \ 2 = 1 }},
    {{= {{f"{
      type: text, text: '♛', left: ${X*50}, top: ${Y*50}, fontSize: 36
    }"}} : queen(X,Y) }}
  ],
  dimensions: {{= {{f"{ width: ${N*50+50}, height: ${N*50+50} }"}} : size(N) }},
  height: 370,
}
```
Expressions are possible in `${...}`: `${X*50}` gives the position in pixels. The queries are described in **Expand Mustache Queries**.

#### Configuration

- `objects`: what is drawn, in order (the last ones are above the others).
- `dimensions`: `width` and `height` of the drawing (default 300 and 150).
- `height`: the height of its box in the ingredient (default 400).
- `style`: CSS for the drawing, such as `"border: 1px dashed green"`.
- `debug`: with `true`, writes the objects, with all their properties, in the console of the browser.

#### Objects

The `type` is `rect`, `circle`, `ellipse`, `triangle`, `line`, `polygon`, `path`, `text`, `image` or `group`. Common properties are `left`, `top`, `width`, `height`, `angle` (degrees), `fill`, `stroke`, `strokeWidth` and `opacity`. A `circle` has a `radius`; a `text` has `text`, `fontSize`, `fontFamily` and `fontWeight`.

Objects can be moved with the mouse, only on the screen. To avoid it, write `selectable: false`.

A `group` keeps some objects together, for example a shape with a text. In it, the positions are from the centre of the group, and the group needs its `width` and `height`:
```javascript
{
  type: group, left: 60, top: 60, width: 60, height: 60, selectable: false,
  objects: [
    { type: circle, left: 0, top: 0, radius: 30, fill: orange },
    { type: text, left: 0, top: 0, text: "7", fontSize: 24 },
  ]
}
```

The library is described in https://fabricjs.com/docs/.

#### Options

- **Predicate** (default `__json__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its drawings.

For nodes and links, **Graph** finds the positions alone.
