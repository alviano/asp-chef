The **JSON Path** operation extracts data from a JSON, and gives a fact for each match of a query.

It works exactly as **JSON Path Plus**, with the same options and the same syntax: use either of them. The JSON is in atoms `__base64__("...")`; for example, on `{"nodes": [1,2]}` the query `$.nodes[*]` with **Output predicate** `node` gives `node(1). node(2).`

The JSON is dropped, unless **Echo** is active.

[Open an example](/example/JSONPathPlus)

§§§§

#### How values become terms

| JSON | ASP |
|---|---|
| `7`, `-2` | the same number |
| `1.5` | a string: `"1.5"` |
| `"Anna"` | a string: `"Anna"` |
| `true`, `false` | the constants `true` and `false` |
| `[1,2]` | more arguments: `1,2` (also for arrays in arrays) |
| `{"id": 1, "name": "Anna"}` | a function for each key: `id(1),name("Anna")` |

For example, from
```json
{
  "users": [
    { "id": 1, "info": { "name": "Alice", "age": 30 } },
    { "id": 2, "info": { "name": "Bob", "age": 25 } }
  ]
}
```
the query `$.users[*]` with **Output predicate** `user` gives
```asp
user(id(1),info(name("Alice"),age(30))).
user(id(2),info(name("Bob"),age(25))).
```
and a rule can take what it needs: `age(N,A) :- user(_, info(name(N),age(A))).`

#### Queries

| Query | Matches |
|---|---|
| `$` | the whole document |
| `$.users` | the property `users` (an array is **one** match: one fact with many arguments) |
| `$.users[*]` | each element of the array |
| `$.users[0]` | the first element |
| `$..name` | every property `name`, at any depth |
| `$.books[?(@.price < 10)].title` | the titles of the elements that satisfy a condition |

The syntax is the one of [JSONPath Plus](https://github.com/JSONPath-Plus/JSONPath). A query without matches gives no facts, and no error.

#### Options

- **Decode** (default `__base64__`): the predicate with the JSON. If it has many documents, the query is applied to each one.
- **Echo** (off by default) keeps the encoded JSON. **Activate it if another ingredient must read the same JSON**, as for a second query.
- **Output predicate** (default `__json__`): the predicate of the facts.

#### What stops the recipe with an error

- A JSON that is not valid: names and texts need double quotes, and comments are not allowed.
- `null` in the result: query only the properties that you need.
- Keys that are not names of ASP functions, as `"Name"` or `"first name"`, in the objects of the result: ask for the values, as in `$.users[*]["first name"]`.
- Texts with a backslash or a newline.
