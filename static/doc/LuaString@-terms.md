The **Lua String @-terms** operation adds terms for strings to each model, as `@string_concat` and `@string_upper`, to use them in the rules below.

For example, `@string_concat("Hello, ", N, "!")` is `"Hello, Ann!"` if `N` is `"Ann"`, and `@string_format("%.2f euro", 1.5)` is `"1.50 euro"`. There are terms to join, cut, search, replace and convert strings: see the list in the details.

Add it above the **Search Models** that uses these terms. Most of them want strings: `"hello"`, not the constant `hello`. Convert other terms with `@string_tostring`.

[Open an example](/example/LuaString@-terms)

§§§§

#### The @-terms

All the arguments are needed: only the base of `@string_tonumber` is optional. Positions start from 1, and negative ones count from the end.

Join and format:

| Term | Example | Value |
|---|---|---|
| `@string_concat(...)` | `@string_concat(1.5, " m")` | `"1.5 m"` |
| `@string_join(sep, ...)` | `@string_join(", ", a, 1, "x")` | `"a, 1, x"` |
| `@string_format(format, ...)` | `@string_format("%s has %d", "Ann", 3)` | `"Ann has 3"` |
| `@string_rep(s, n)` | `@string_rep("ab", 3)` | `"ababab"` |
| `@string_double_quote(s)` | `@string_double_quote("say")` | `"\"say\""` |

Parts and changes:

| Term | Example | Value |
|---|---|---|
| `@string_len(s)` | `@string_len("hello")` | `5` |
| `@string_sub(s, from, to)` | `@string_sub("hello", 2, 3)` | `"el"` |
| | `@string_sub("hello", -3, -1)` | `"llo"` |
| `@string_lower(s)`, `@string_upper(s)` | `@string_upper("AbC")` | `"ABC"` |
| `@string_reverse(s)` | `@string_reverse("abc")` | `"cba"` |

Search and replace (`pattern` is a pattern of Lua: `%d` is a digit, `%a` a letter, `+` one or more):

| Term | Example | Value |
|---|---|---|
| `@string_find(s, pattern, start)` | `@string_find("hello", "l", 1)` | `3` |
| `@string_match(s, pattern, start)` | `@string_match("ab12", "%d+", 1)` | `"12"` |
| | `@string_match("k=v", "(%w+)=(%w+)", 1)` | `"k"` |
| `@string_gmatch(s, pattern)` | `@string_gmatch("one two", "%a+")` | `"one"` and `"two"`: a term for each match, and none is not an error |
| `@string_gsub(s, pattern, new)` | `@string_gsub("a-b-c", "-", "+")` | `"a+b+c"` |

Convert:

| Term | Example | Value |
|---|---|---|
| `@string_tostring(term)` | `@string_tostring(f(a,1.5))` | `"f(a,1.5)"` |
| `@string_tonumber(s)` | `@string_tonumber("42")` | `42` |
| `@string_tonumber(s, base)` | `@string_tonumber("ff", 16)` | `255` |
| `@string_byte(s, position)` | `@string_byte("ABC", 2)` | `66` |
| `@string_char(...)` | `@string_char(65, 66)` | `"AB"` |

#### Notes

- `@string_concat`, `@string_join`, and `%s` in a format accept any term. Decimals are written with all their digits.
- `@string_tostring("a")` keeps the quotes: it is `"\"a\""`.
- `@string_tonumber` is for integers only. For the text of a decimal, use `@expr("1.5")` of **Lua Expression @-terms**.
- Lengths and positions are in bytes: `@string_len("è")` is `2`. `@string_lower` and `@string_upper` change only the letters from a to z.

#### Options

- **Predicate** (default `__base64__`): the predicate of the encoded functions. If you change it, change also the **Decode predicate** of the ingredients that use them.
- **Prefix** (default `string_`): the start of the names. With `s_`, `@string_upper` is `@s_upper`.

#### Errors

- `cannot convert to value`: there is no result, as `@string_find`, `@string_match` or `@string_tonumber` that find nothing. To know if a string has a pattern, without errors: `has(S) :- text(S), @string_gsub(S, "%d", "") != S.`
- `attempt to index a nil value (local 'i')`: the last argument is missing, e.g. the start of `@string_find`.
- `string expected, got nil`: the argument is not a string, but a constant or a number.

#### Recipes of version 1

Decimals of version 1 of ASP Chef, as `real("3.14")`, are accepted: `@string_format("%.1f", real("3.14"))` is `"3.1"`.
