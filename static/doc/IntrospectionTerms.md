The **Introspection Terms** operation adds the terms `@functor`, `@arity` and `@argument` to each model, to take apart any term in the rules below.

For the term `person(john,25)`, `@functor(X)` is `"person"` (a string), `@arity(X)` is `2`, and `@argument(X,1)` is `john`. Use them when the terms have different names or numbers of arguments: otherwise, `name(N) :- wrap(person(N,_)).` is enough.

The definitions are encoded in an atom `__at_term__`: in the **Search Models** below, set **Decode predicate** to `__at_term__`, or change the predicate here to `__base64__`.

[Open an example](/example/IntrospectionTerms)

§§§§

#### The @-terms

- `@functor(term)`: the name of a constant or of a term, as a string. It is `""` for tuples.
- `@arity(term)`: the number of arguments, `0` for constants.
- `@argument(term, index)`: the argument at that position, from 1. With index 0, it is as `@functor`.
- `@error(FORMAT, ...)`: a term for an error of yours, as `@error("bad value %s", X)`.
- `@error_message(error)`: the text of an error, also of those given by the others.

With `wrap(person(john,25)).`, the rules
```asp
name(@functor(X)) :- wrap(X).
argument(I, @argument(X,I)) :- wrap(X), I = 1..@arity(X).
```
add
```asp
name("person"). argument(1,john). argument(2,25).
```

#### Errors are terms

`@argument` with an index that is too large, and `@functor` of a number or a string, do not stop the program. They give a term `error(FORMAT, ...)`, that `@error_message` makes readable:
```asp
message(@error_message(@argument(X,3))) :- wrap(X).
```
gives `message("person(john,25) has no argument at index 3").`

To leave them out, use `I = 1..@arity(X)`, as above.

These are errors that stop the recipe, instead: `@arity` and `@argument` of a number or a string, and a negative index.

#### Options

- **Encode predicate** (default `__at_term__`): the predicate of the encoded definitions.
- **@argument**, **@arity**, **@error**, **@error_message**, **@functor**: the names of the terms, to change if your Lua functions have the same names. **@error** is also the name of the error terms.

#### Other operations

- **Lua @-terms**, to write functions for terms.
- **Wrap**, to have the atoms of a model as terms of one predicate: then these terms can look at any atom.
