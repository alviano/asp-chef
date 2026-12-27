The **Expand Mustache Queries** operation applies all *mustache queries* occurring in a Base64-encoded string.

Mustache queries (or directives) have the form 
`{{ program with #show directives }}`
(or `{{= (terms) : conjunctive_query }}` as a shortcut for `{{ #show (terms) : conjunctive_query. }}`).

The model in which the mustache query occurs is queried accordingly, and the result replaces the mustache query in the Base64-encoded string.

In each mustache query, the output can be ordered via the variadic predicate `sort`, specifying the indices of the terms to use (positive for ascending, negative for descending).

The separator of the obtained substitutions can be specified with `separator("\n")`. Similarly, `term_separator/1`, `prefix/1` and `suffix/1` can be used to customize the print of each obtained substitution.

To account for duplicates, as ASP has a set-semantics, the predicate `show` can be used:
`show(f(terms), ...)` will be expanded to `f(terms)` (properly interpreted), and the extra terms in `...` are discarded. 

Tree-like data structures can be processed using the `tree` predicate:
- `tree(ID, root(NODE), children_on("{CHILDREN}"), separator(", "))` to produce in output the tree identified by `ID`, rooted at `NODE`, with children placed on the first occurrence of `{CHILDREN}` and separated by `, `; `children_on` and `separator` are optional. 
- `tree(ID, node(NODE, "STRING REPRESENTATION"))` to format the `NODE`.
- `tree(ID, link(PARENT, CHILD))` to specify links.

To ease the application of several queries with the same separators (or other atoms/terms), it is possible to add elements to a persistent array using 
`{{+ (terms) : conjunctive_query }}` or
`{{* program with #show directives }}`.
The same array can be reset to the empty array using 
`{{-}}` (no query within such curly brackets is permitted).

The expansion can be reiterated by enabling the **Expand queries again** option: queries can give other queries, expanded by the next stage (at most 100 stages).
A query given by another query has the persistent array of the place where it was written; begin the inner text with `{{-}}` to have an empty one.
Only the queries written in the text are expanded: `{{` and `}}` in the data (the atoms of the model, also if decoded by `base64` and `json`) are just text.
Mind that another ingredient reading the result does not know where its parts come from.

A query cannot be directly inside another query: put the inner one in `{{f"..."}}`, and enable **Expand queries again** (see the detailed docs).

Other predicates are thought to be coupled with **Markdown** ingredients.
They are described next.

Tables can be specified by the variadic predicates `th` and `tr`. 
Alignment of columns (by default left) can be specified in `th` by terms `left("column header")`, `center("col")`, `right("col")`. 
Alternatively, `matrix/3` can be used to produce a table by specifying values for each cell. 
Row 0 can be used to provide header cells. 
Columns are indexed by 1.

Ordered and unordered lists can be specified by the variadic predicates `ol` and `ul`.

Predicates `png/1`, `gif/1` and `jpeg/1` can be used to show a Base64-encoded image.

Predicate `base64/1` decodes Base64-encoded content.

Predicate `qrcode/1` (and links `[...](qrcode)`) are shown as QR-codes.

Predicate `json/2+` can be used to extract data from a JSON using jsonpath-plus queries. The predicate accepts the encoded base64 JSON and a jsonpath-plus query: `json(BASE64, "QUERY")` gives every match of the query (each element, if it is an array), and `json(BASE64, "QUERY", p)` gives facts `p(VALUE).` instead.

Mustache queries have access to the **Lua Chef Library**.
Check details in the following operations:
- **Lua Expression @-terms**
- **Lua String @-terms**

Finally, it is possible to use `{{"MULTILINE STRING!"}}` and `{{f"MULTILINE ${FORMAT} STRING!"}}`, described in the detailed docs.

§§§§

Regarding *multiline* strings, let's start from the example in the **Tabulator** docs:
```javascript
{{+ separator(", ") }}

{
  height:205,
  data:[
    {{= @string_format("{id: %d, name: '%s', age: %d, col: '%s', dob: '%s'}", Id, Name, Age, Color, DoB) : data(Id, Name, Age, Color, DoB) }}
  ],
  layout:"fitColumns",
  columns:[ 
    {title: "Name", field: "name", width: 150},
    {title: "Age", field: "age", hozAlign: "left", formatter: "progress"},
    {title: "Favourite Color", field: "col"},
    {title: "Date Of Birth", field: "dob", sorter: "date", hozAlign: "center"},
  ],
}
```
It uses a format string to provide JSON objects:
```javascript
    {{= @string_format("{id: %d, name: '%s', age: %d, col: '%s', dob: '%s'}", Id, Name, Age, Color, DoB) : data(Id, Name, Age, Color, DoB) }}
```
Let's improve the above line with a *multiline* string:
```javascript
    {{= @string_format({{"{
      id: %d, 
      name: '%s', 
      age: %d, 
      col: '%s', 
      dob: '%s'
    }"}}, Id, Name, Age, Color, DoB) : data(Id, Name, Age, Color, DoB) }}
```
Even better, we can use a *formatted multiline* string:
```javascript
    {{= {{f"{
      id: ${Id:%5d}, 
      name: '${Name}', 
      age: ${Age}, 
      col: '${Color}', 
      dob: '${DoB}'
    }"}} : data(Id, Name, Age, Color, DoB) }}
```
Note that above we used `${Id:%5d}` to showcase the possibility of using string formatters (supported by Lua).
If not specified, the f-multiline mustache uses `%s` as default.

Regarding the **Expand queries again** option, let us consider the following input
```asp
entity("Relation").
attribute("Relation", "A").
attribute("Relation", "B").
```
We can obtain the string `Relation(A, B)` by expanding (recursively) the following encoded content:
```asp
{{= {{f"${R}({{ 
    #show A : attribute("${R}",A).
    #show separator(", ").
  }})"}} : entity(R) }}
```
In fact, the content is first expanded to
```asp
Relation({{ 
    #show A : attribute("Relation",A).
    #show separator(", ").
  }})
```
and finally (in the second stage) to `Relation(A, B)`.
Note that the inner mustache query is part of the _formatted multiline_ string, so it is expanded only in the second stage.

In a _formatted multiline_ string, `${...}` is replaced also in the inner queries, but not in an inner `{{f"..."}}`: its variables are those of the inner query.
For example, given `p(1..2)`, the content
```asp
{{= {{f"${X}: {{= {{f"<${Y:%02d}>"}} : p(Y), Y != ${X} }}"}} : p(X) }}
```
is first expanded to
```asp
1: {{= {{f"<${Y:%02d}>"}} : p(Y), Y != 1 }}
2: {{= {{f"<${Y:%02d}>"}} : p(Y), Y != 2 }}
```
and finally to
```
1: <02>
2: <01>
```

A query is closed by the first `}}` that is not in a string, in a comment or in a set, so that `{{= X : X = #count{Y : p(Y)}}}` is fine.
In a string of `{{= ... }}`, `{{` and `}}` are text: `{{= "{{ name }}" }}` gives `{{ name }}`.

Out of queries, `{{"..."}}` gives the string with its quotes (and the escapes that are needed), and `{{f"..."}}` its value.
