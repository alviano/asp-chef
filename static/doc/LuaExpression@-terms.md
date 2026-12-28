The **Lua Expression @-terms** operation adds the terms `@expr(...)` and `@exprf(...)` to each model, to calculate with the mathematical functions of Lua in the rules below.

The arguments of `@expr` are joined in one expression: `@expr("math.sqrt(", X, ")")` is `1.4142135623731` if `X` is `2`. `@exprf` takes a format, then the values: `@exprf("%d^2 + %d^2", X, Y)`.

Add it above the **Search Models** that uses these terms. Results are integers, decimals, strings, or `true` and `false`. For sums, products and comparisons, also of decimals, plain rules are enough and exact.

[Open an example](/example/LuaExpression@-terms)

§§§§

#### The @-terms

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

Other modules of Lua, as `os`, are not available. For texts, **Lua String @-terms** is simpler.

#### Numbers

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

#### Options

- **Encode predicate** (default `__base64__`): the predicate of the encoded functions. If you change it, change also the **Decode predicate** of the ingredients that use them.
- **Prefix** (default `expr`): the start of the names. With `calc`, they are `@calc`, `@calcf`, `@calc_string` and `@calcf_string`.

#### Common mistakes

- `unexpected symbol near <eof>`: the expression is not complete. Look at it with `@expr_string`.
- A negative value needs care: `@expr(X, "^2")` with `X = -3` is `-3^2`, that is `-9` for Lua. Write `@expr("(", X, ")^2")`.
- A name that Lua does not know gives `"nil"`: `@expr("foo")`. Write constants in quotes: `'foo'`.
- An integer with more than 64 bits among the arguments is an error.
- A division by zero gives `real("inf")` or `real("-inf")`; `0/0` gives `real("-nan")` or `real("nan")`.

#### Recipes of version 1

In version 1 of ASP Chef decimals were given as `real("21.5")`. They are still accepted, and give results of the same kind: `@expr(real("21.5"), "/2")` is `real("10.75")`. Rules cannot compare or sum them.
