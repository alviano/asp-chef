The **@vis.js/Timeline** operation draws events and periods on a line of time, for example a timetable or a plan, from the atoms of each model, with the vis.js library.

The configuration is the object given to vis.js, with `items`, `groups` and `options`,, Base64-encoded in an atom of **Predicate** (default `__vis__`): write it with **Encode**, with that predicate. It can be relaxed JSON (keys without quotes, comments), and take the data from the model with mustache queries.

Each item has `content` and `start`, and `end` if it is a period. Drag to move in time, and use the wheel to zoom.

The configuration is removed from the output, unless **Echo** is on; the other atoms are forwarded.

[Open an example](/example/@vis.js/Timeline)

§§§§

#### Example

The input has the rooms and the talks of a workshop (id, title, room, start, end):
```asp
room(1,"Main hall"). room(2,"Lab").
talk(1,"Welcome",1,"09:00","09:30").
talk(2,"Rules in practice",1,"09:30","10:30").
talk(3,"Tutorial: charts",2,"09:45","11:15").
talk(4,"Planning trains",1,"11:00","12:00").
talk(5,"Demo session",2,"11:30","12:30").
```
This content in **Encode**, with predicate `__vis__`, gives a row for each room:
```javascript
{{+ separator(", ") }}
{
  groups: [
    {{= {{f"{ id: ${R}, content: '${NAME}' }"}} : room(R,NAME) }}
  ],
  items: [
    {{= {{f"{
      id: ${ID}, group: ${R}, content: '${TITLE}',
      start: '2026-09-14T${START}', end: '2026-09-14T${END}'
    }"}} : talk(ID,TITLE,R,START,END) }}
  ],
  options: {
    start: "2026-09-14T08:30",
    end: "2026-09-14T13:00",
  },
}
```
Each query writes an object for each atom, with a comma between them. The queries are described in **Expand Mustache Queries**.

Dates are `"2026-09-14"` or, with the time, `"2026-09-14T09:30"`. If a plan has numbers in place of times, compute the text in the query: `'2026-09-14T${H:%02d}:00'` gives `09:00` for `H` equal to 9.

#### Items with and without an end

A property may be `null`. With atoms such as `event(1,"Exam","2026-06-10")` and, only for some of them, `end(1,"2026-06-12")`, the query is
```javascript
{{
  #show separator(", ").
  #show {{f"{ id: ${I}, content: '${T}', start: '${S}', end: ${E} }"}} : event(I,T,S), the_end(I,E).
  the_end(I,{{f"'${E}'"}}) :- end(I,E).
  the_end(I,null) :- event(I,_,_), not end(I,_).
}}
```

#### Settings

- `groups`: the rows. Without them, all the items are together, and no `group` is needed.
- `type` of an item: `"box"`, `"point"`, `"range"` or `"background"`.
- `start` and `end` in `options`: the dates in view at first. Without them, all the items are in view.
- `stack: false` in `options`: items can be one over the other.

All of them are in https://visjs.github.io/vis-timeline/docs/timeline/.

#### Options

- **Predicate** (default `__vis__`): its atoms contain the configuration.
- **Multi-Stage** (default off): expands also the queries that come from other queries.
- **Echo** (default off): leaves the configuration in the output.
- **Model Index** (default off): writes the number of the model above its timelines.
