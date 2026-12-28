**Deprecated**: its functions need no ingredient any more. Remove it, unless you changed its options. Recipes that have this operation still work.

The **@deprecated/Lua String @-terms** operation adds functions for strings, as `@string_concat` and `@string_upper`, to each model, for the rules below. Now every program that calls them has them.

They are in the documentation of **Lua @-terms**, under *Ready-made functions*.

§§§§

#### Options

- **Predicate** (default `__base64__`): the predicate of the encoded functions. If you change it, change also the **Decode predicate** of the ingredients that use them.
- **Prefix** (default `string_`): the start of the names. With `s_`, `@string_upper` is `@s_upper`. Only the names with the default prefix need no ingredient.

#### Recipes of version 1

Decimals of version 1 of ASP Chef, as `real("3.14")`, are accepted: `@string_format("%.1f", real("3.14"))` is `"3.1"`.
