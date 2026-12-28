The **Lua @-terms** operation adds Lua functions to each model, to call them in the rules of the ingredients below.

Write the functions in the editor:
```lua
function successor(x)
  return x.number + 1
end
```
Then, in the rules of **Search Models**, `next(@successor(1)).` gives `next(2).`

The functions are encoded in an atom `__base64__`, that **Search Models**, **Optimize** and similar operations add to their program. Arguments are not Lua values: use `x.number` for numbers and `x.string` for strings.

[Open an example](/example/Lua@-terms)

§§§§

Use Lua for what is hard to write in rules: dates, texts, numeric functions. For common functions there is no need to write code: `@string_upper("a")` and `@expr("math.sqrt(", X, ")")` are always there, see *Ready-made functions* below.

#### Arguments

- `x.number`: the value of a number. For a decimal it is a decimal, with about 15 digits.
- `x.string`: the text of a string, without quotes.
- `x.name` and `x.arguments`: the name of a constant or of a term, and the list of its arguments (from 1). For `f(a,b)`, `x.name` is `"f"` and `x.arguments[1]` is `a`.
- `tostring(x)`: any term, as it is written in ASP.

A value that is not of the right kind is `nil`: `x.string` for `hello`, a constant and not a string, leads to an error.

#### Results

- A number or a string of Lua: `3 / 2` gives `1.5`, and `4 / 2` gives `2`.
- Decimals have about 15 digits, and at most 15 after the point if they are between -1 and 1: `1e-20` gives `0.0`. For smaller numbers, return a string, as `string.format("%g", x)`, or multiply them.
- A term, as one of the arguments or a new one: `clingo.Function("pair", {x, clingo.Number(1)})` gives `pair(a,1)`.
- A list gives one value for each element, as `(1;4;9)` in a rule.
- `nil` and booleans are errors: for true and false, return `1` and `0`, or `clingo.Function("true")`.

For example, with this function the rule `s(@squares(3)).` gives `s(1). s(4). s(9).`
```lua
function squares(n)
  local res = {}
  for i = 1, n.number do
    res[i] = i * i
  end
  return res
end
```

#### Ready-made functions

These need no ingredient: every program that calls them has them, in **Search Models**, **Optimize** and the others, and in Mustache queries. A function of yours with the same name takes their place.

[Open an example with strings](/example/LuaString@-terms), or [one with expressions](/example/LuaExpression@-terms)

#### Functions for strings

Most of them want strings: `"hello"`, not the constant `hello`. Positions start from 1, and negative ones count from the end. The arguments in square brackets are optional.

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
| `@string_sub(s, from[, to])` | `@string_sub("hello", 2, 3)` | `"el"` |
| | `@string_sub("hello", -3)` | `"llo"` |
| `@string_lower(s)`, `@string_upper(s)` | `@string_upper("AbC")` | `"ABC"` |
| `@string_reverse(s)` | `@string_reverse("abc")` | `"cba"` |

Search and replace (`pattern` is a pattern of Lua: `%d` is a digit, `%a` a letter, `+` one or more):

| Term | Example | Value |
|---|---|---|
| `@string_find(s, pattern[, start])` | `@string_find("hello", "l")` | `3` |
| `@string_match(s, pattern[, start])` | `@string_match("ab12", "%d+")` | `"12"` |
| | `@string_match("k=v", "(%w+)=(%w+)")` | `"k"` |
| `@string_gmatch(s, pattern)` | `@string_gmatch("one two", "%a+")` | `"one"` and `"two"`: a term for each match, and none is not an error |
| `@string_gsub(s, pattern, new)` | `@string_gsub("a-b-c", "-", "+")` | `"a+b+c"` |

Convert:

| Term | Example | Value |
|---|---|---|
| `@string_tostring(term)` | `@string_tostring(f(a,1.5))` | `"f(a,1.5)"` |
| `@string_tonumber(s)` | `@string_tonumber("42")` | `42` |
| `@string_tonumber(s[, base])` | `@string_tonumber("ff", 16)` | `255` |
| `@string_byte(s[, position])` | `@string_byte("ABC", 2)` | `66` |
| `@string_char(...)` | `@string_char(65, 66)` | `"AB"` |

- `@string_concat`, `@string_join`, and `%s` in a format accept any term. Decimals are written with all their digits.
- `@string_tostring("a")` keeps the quotes: it is `"\"a\""`.
- `@string_tonumber` is for integers only. For the text of a decimal, use `@expr("1.5")`.
- Lengths and positions are in bytes: `@string_len("è")` is `2`. `@string_lower` and `@string_upper` change only the letters from a to z.

Errors:
- `cannot convert to value`: there is no result, as `@string_find`, `@string_match` or `@string_tonumber` that find nothing. To know if a string has a pattern, without errors: `has(S) :- text(S), @string_gsub(S, "%d", "") != S.`
- `string expected, got nil`: the argument is not a string, but a constant or a number.

#### Expressions

`@expr` and `@exprf` calculate with the mathematical functions of Lua. For sums, products and comparisons, also of decimals, plain rules are enough and exact.

- `@expr(...)`: joins the arguments in an expression, and gives its value
- `@exprf(format, ...)`: the expression is written with a format (`%d` integer, `%s` any value, `%.2f` two decimals), and gives its value
- `@expr_string(...)` and `@exprf_string(format, ...)`: only the expression, as a string, to see what is evaluated

| Term | Value |
|---|---|
| `@expr("2^10")` | `1024` |
| `@expr("7 % 3")` | `1` |
| `@expr("1/4")` | `0.25` |
| `@expr("math.floor(", 2.7, ")")` | `2` |
| `@expr("1 < 2")` | `true` |
| `@exprf("%d * %d + 1", 3, 4)` | `13` |
| `@expr_string("1+", 2, "*", 3)` | `"1+2*3"` |

An expression can use:
- `math`: `math.sqrt`, `math.abs`, `math.floor`, `math.ceil`, `math.min`, `math.max`, `math.sin`, `math.log`, `math.pi`...
- `string`: `string.upper`, `string.sub`, `string.byte`...
- `tostring` and `tonumber`

Other modules of Lua, as `os`, are not available. For texts, `@string_...` is simpler.

Results that are not integers are decimals, with up to 15 digits, that rules can compare and sum as any other number: `@expr(21.5, "/2")` is `10.75`.

Results that are integers are:
- decimals, if there is a decimal among the arguments: `@expr(21.5, "*2")` is `43.0`, as `21.5*2` in a rule (but `math.floor` and `math.ceil` give integers);
- integers, otherwise: `@expr("6/2")` is `3`.

The rules calculate exactly, Lua with about 15 digits: do not use `=` for the results of functions, but a small difference. The program
```asp
pi(@expr("math.pi")).
two_pi(@expr("2 * math.pi")).
greater :- pi(PI), two_pi(PI2), PI2 > PI.
equal :- pi(PI), two_pi(PI2), @expr("math.abs(2 * ", PI, " - ", PI2, ") <= 0.000001") = true.
```
gives
```asp
pi(3.14159265358979). two_pi(6.28318530717959). greater. equal.
```

Errors:
- `unexpected symbol near <eof>`: the expression is not complete. Look at it with `@expr_string`.
- A negative value needs care: `@expr(X, "^2")` with `X = -3` is `-3^2`, that is `-9` for Lua. Write `@expr("(", X, ")^2")`.
- A name that Lua does not know gives `"nil"`: `@expr("foo")`. Write constants in quotes: `'foo'`.
- An integer with more than 64 bits among the arguments is an error.
- A division by zero gives `real("inf")` or `real("-inf")`; `0/0` gives `real("-nan")` or `real("nan")`.

#### Notes

- @-terms are evaluated while grounding: their arguments must have a value from the atoms of the body, and they cannot depend on the choices of the solver.
- The functions must be above the ingredients that call them. The encoded atom is removed by the first **Search Models**, unless it has **Keep encoded content** on.
- More than one ingredient of this kind can be used: give different names to the functions.
- A function `main`, and so propagators, is not supported.

#### Options

- **Predicate** (default `__base64__`): the predicate of the encoded functions. If you change it, change also the **Decode predicate** of the ingredients that call them.

#### Errors

- A mistake in the code is an error of the ingredient that uses the functions, with the line in this one.
- `cannot convert to value (got nil)`: the function gives no value. Often a `return` is missing, or is only in one branch of an `if`. With `(got nan)`, the result is not a number, as for `0/0`.
- `#end` cannot be in the code, not even in a string or in a comment: it ends the script. In a string, write `"#" .. "end"`.
- `attempt to index a nil value (local 'b')`: the function has more arguments than those given.
- A function that does not exist is only a warning, and its rule gives nothing: check the name if atoms are missing.
