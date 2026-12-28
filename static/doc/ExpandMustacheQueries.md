The **Expand Mustache Queries** operation replaces the queries `{{ ... }}` in an encoded text with their results on the atoms of the model.

The text is in atoms `__base64__("...")`, usually from **Encode**. In it, `{{= (X,Y) : age(X,Y) }}` is replaced by a line for each answer, as `Ann, 31`. The result is encoded again in the same predicate.

Markdown, charts, tables and forms expand their queries by themselves: use this ingredient for the others, or to see the result. The details have the whole syntax of the queries.

[Open an example](/example/ExpandMustacheQueries)

§§§§

#### Options

- **Predicate** (default `__base64__`): its atoms contain the text to expand.
- **Expand queries again** (off by default): expands also the queries that come from other queries (see "Queries that give queries" below).

The examples below use this model:
```asp
person("Ann",31). person("Bob",25). p(1..3). price(tea,1.5). price(cake,3.0).
```

#### Forms of the queries

| In the text | What it gives |
|---|---|
| `{{= TERM : BODY }}` | `TERM` for each answer of `BODY`; it is short for `{{ #show TERM : BODY. }}` |
| `{{= TERM }}` | `TERM`, without conditions |
| `{{ PROGRAM }}` | what is given by the `#show` directives of a program, which can have also rules |
| `{{+ TERM : BODY }}` | nothing here: its result is added to all the queries below (e.g., `{{+ separator(", ") }}`) |
| `{{* PROGRAM }}` | the same, with `#show` directives |
| `{{-}}` | nothing: it cancels all that was added by `{{+ }}` and `{{* }}` |
| `{{"TEXT"}}` | a string on one or more lines, with quotes in it |
| `{{f"TEXT"}}` | the same, where `${TERM}` is replaced by a value |

In a query, the atoms of the model are facts, and only what `#show` mentions is printed. Terms of the model that are not atoms, as numbers, are in `__const__(X)`. Rules of a query are not seen by the other queries. Aggregates go in the body: `{{= N : N = #count{X : p(X)} }}`, which gives `3`.

A program must have an answer set, and only the first one is used.

#### What can be printed

| Term | Printed as |
|---|---|
| `X`, if it is a number or a string | its value, without quotes |
| `(X,Y)` | the values, with `, ` between them |
| `(X,)` | the value of `X`, whatever it is |
| `show(TERM, ...)` | as `TERM`, which is one of the others in this table; what follows is not printed (see below) |
| `ul(X,...)`, `ol(X,...)` | an item of a list, or of a numbered list |
| `th(X,...)`, `tr(X,...)` | the header and a row of a table |
| `matrix(ROW,COLUMN,X)` | a cell of a table |
| `tree(ID,...)` | a tree |
| `png(X)`, `gif(X)`, `jpeg(X)` | an image, from its Base64 encoding |
| `qrcode(X)` | a QR code |
| `base64(X)` | the text encoded in `X` |
| `json(X,"QUERY")` | the values found in the JSON encoded in `X` |

**A constant or a function alone is not printed**: with `{{= X : price(X,_) }}`, `tea` gives the message `Unknown predicate: tea - Should you try (TERM,)?`. Write `{{= (X,) : price(X,_) }}`.

Lists, tables, images and QR codes are written in Markdown, so they are drawn only by a **Markdown** ingredient.

#### Order and separators

These terms are not printed, and change how the others are:

| Term | Meaning | Default |
|---|---|---|
| `sort(I,...)` | sort by the argument `I`, then by the next ones; `-I` for the descending order | the order of clingo, which can change |
| `separator("TEXT")` | between the answers | a newline |
| `term_separator("TEXT")` | between the terms of an answer | `, ` |
| `prefix("TEXT")`, `suffix("TEXT")` | before and after each answer | nothing |

For example
```asp
{{ #show (X,Y) : person(X,Y).
   #show sort(2).
   #show separator("; ").
   #show term_separator(": "). }}
```
gives `Bob: 25; Ann: 31`. In these strings, `\n` is a newline. To use the same settings in many queries, write them once, before the queries:
```asp
{{+ separator(", ") }}
{{= X : p(X) }}
```

#### Repeated values, and sorting by what is not printed

Answers are a set, so two equal ones are printed once. With `show`, the terms after the first one make them different, and `sort` can use them:
```asp
{{ #show show((X,), Y) : person(X,Y). #show sort(-2). }}
```
gives the names from the oldest person, without ages: `Ann`, then `Bob`.

#### Strings with values

`{{f"..."}}` is the easiest way to write a text with values:
```asp
{{= {{f"${X} costs ${Y:%.2f}"}} : price(X,Y) }}
```
gives
```text
tea costs 1.50
cake costs 3.00
```
- `${TERM}` can be an expression, as `${X*2}`, or an @-term.
- After `:` there is a format of Lua: `%s` (the default), `%d` (integers only: `1.5` is an error), `%.2f`, `%03d`, `%-10s`...
- Newlines and quotes need no escape, so it is good for the JSON of a chart: `{{f"{name: "${X}", y: ${Y}}"}}`.
- Out of a query, `{{f"..."}}` gives its text, and `{{"..."}}` its text as a string, with quotes and escapes.

In all the queries you can use the @-terms of **Lua String @-terms** (as `@string_upper(X)` and `@string_join(SEPARATOR, X, Y)`) and of **Lua Expression @-terms** (as `@expr(X, "/", 4)`), without adding those ingredients.

#### Lists and tables

```asp
{{ #show th("Name", right("Age")).
   #show tr(X,Y) : person(X,Y).
   #show sort(1). }}
```
gives
```markdown
|Name|Age|
|:-|-:|
|Ann|31|
|Bob|25|
```
- Columns are aligned to the left, or as told by `left("...")`, `center("...")` and `right("...")` in `th`.
- The header is always before the rows. A table in Markdown needs one, and newlines as separator.

With `matrix`, cells can be given in any order: row 0 is the header, and columns start from 1.
```asp
{{ #show matrix(0,X,X) : p(X). #show matrix(X,Y,X*Y) : p(X), p(Y). }}
```
gives
```markdown
|1|2|3|
|-|-|-|
|1|2|3|
|2|4|6|
|3|6|9|
```

#### Trees

- `tree(ID, node(NODE, "TEXT"))` is the text of a node, where `{CHILDREN}` is the place of its children.
- `tree(ID, link(PARENT, CHILD))` is a link.
- `tree(ID, root(NODE))` prints the tree from that node. It can be followed by `children_on("PLACE")`, to use something else in place of `{CHILDREN}`, and `separator("TEXT")`, between the children (default `, `).

```asp
{{ #show tree(t, node(1, "sum({CHILDREN})")).
   #show tree(t, node(2, "x")).
   #show tree(t, node(3, "y")).
   #show tree(t, link(1, (2;3))).
   #show tree(t, root(1)). }}
```
gives `sum(x, y)`. Every node needs its text, and cycles are not allowed.

#### Encoded data

- `{{= base64(X) : text(X) }}` prints a text that is encoded in the model.
- `{{= json(X, "$.users[*].name") : data(X) }}` prints each value found by a query of **JSON Path Plus**; the elements of an array are given one by one.
- `{{= json(X, "$.users[*].name", user) : data(X) }}` gives facts, as `user("Ann").` A text that is also a term of ASP is not quoted: `bob` gives `user(bob).`

#### Queries that give queries

A query cannot be directly inside another query: put the inner one in `{{f"..."}}`, and activate **Expand queries again**. For example, with
```asp
entity("Relation"). attribute("Relation","A"). attribute("Relation","B").
```
the text
```asp
{{= {{f"${R}({{
    #show A : attribute("${R}",A).
    #show separator(", ").
  }})"}} : entity(R) }}
```
is first expanded to
```asp
Relation({{
    #show A : attribute("Relation",A).
    #show separator(", ").
  }})
```
and then to `Relation(A, B)`.

- `${...}` is replaced also in the inner query, but not in an inner `{{f"..."}}`, whose variables are those of the inner query.
- The settings of `{{+ }}` and `{{* }}` hold also for the inner queries. Begin the inner text with `{{-}}` to have none.
- Only queries written in the text are expanded: `{{` and `}}` in the data are just text.
- The expansion stops with an error after 100 stages.

#### Common mistakes

- `this query is not closed`: a `}}` is missing. A `}}` in a string, a comment or a set does not close the query, so `{{= X : X = #count{Y : p(Y)}}}` is fine.
- `expected one of ',' ';' '.'`: in `{{ ... }}`, `{{* ... }}` directives end with `.`; in `{{= ... }}` and `{{+ ... }}` they do not, and have no `#show`.
- `Unknown predicate`: only the terms in the tables above are printed. Write `(TERM,)`.
- Nothing is printed: no atom satisfies the body. Check the output of the ingredient above.
- `{{= "{{ name }}" }}` prints `{{ name }}`, if you need braces in the result.
