The **Introspection Terms** operation extends models in input with some encoded Lua content.

The definitions are Base64 encoded and wrapped by the specified predicate (defaulting to `__at_term__`).

The name of the unary predicate can be specified in the recipe.
Moreover, the name of the @-terms defined by this operation can be customized.

§§§§

This operation introduces specialized **Lua scripts** into your ASP program that allow for powerful "introspection" into the data terms.

#### What are Custom Terms?

ASP solvers like Clingo allow for custom @-terms defined in Lua or Python. This operation automatically generates and encodes these functions as Base64 strings, which you can then "load" into your program.

#### Defined Functions

The generated Lua code includes several useful @-functions:
- **`@argument(term, index)`**: Gets the argument at the given index (1-based) of a functor term (index 0 gives the functor, as `@functor`).
- **`@arity(term)`**: Returns the arity (number of arguments) of a term.
- **`@functor(term)`**: Gets the name (functor) of the term, as a string.
- **`@error(details)`**: Builds an error term `error(FORMAT, ARGS...)`; it is returned by the other @-terms when they cannot process their arguments (e.g., `@argument(a, 1)`).
- **`@error_message(error_term)`**: Returns a human-readable error message (a string) from an error term.

The names of all these @-terms can be changed in the ingredient.

#### Example: Processing Wrapped Atoms

If you have an atom `wrap(person(john, 25))` and you want to extract "person" as a string and "john" as a constant:
```asp
name(@functor(X)) :- wrap(X).
first_arg(@argument(X, 1)) :- wrap(X).
```

#### Integration with Recipe

1.  Add the **Introspection Terms** ingredient.
2.  Add a **Search Models** ingredient.
3.  In the **Search Models** ingredient, set the decode predicate to `__at_term__` (or to the predicate chosen in **Introspection Terms**), so that the Lua script is added to the program, and use the `@-terms` in your rules.

