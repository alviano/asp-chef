The **Lua Expression @-terms** operation extends models in input with some encoded Lua content.

The definitions are base64 encoded and wrapped by predicate `__base64__`.

The name of the unary predicate `__base64__` can be specified in the recipe. 
Moreover, the prefix of the @-terms defined by this operation can be customized.

The provided @-terms target (arithmetic) expressions.
Details are provided in the extended documentation.

§§§§

#### Implemented @-terms

##### Expression Evaluation
* `@expr(...)` - concatenates the arguments to obtain an expression, and returns its evaluation
* `@exprf(format, ...)` - evaluates the format string to obtain an expression, whose evaluation is returned

##### Expressions as Strings
* `@expr_string(...)` - returns the string evaluated by `@expr(...)`
* `@exprf_string(format, ...)` - returns the string evaluated by `@exprf(format, ...)`


Expressions are evaluated in a restricted environment.
The following functions and modules are accessible:
* `tostring()` - converts its argument to a string
* `tonumber()` - converts its argument to a number 
* `math` - built-in module for mathematics, including (among other functions)
  * `math.abs(x)` - returns the absolute value of `x`
  * `math.acos(x)` - returns the arc cosine of `x` in radians
  * `math.ceil(x)` - returns the smallest integer greater than or equal to `x`
* `string` - built-in module for strings, including (among other functions)
  * `string.byte(s, i, j)` - returns the ASCII code of characters in string `s` from index `i` to `j`
  * `string.char(...)` - converts ASCII codes into a string
  * `string.reverse(s)` - reverses the string `s`
  * `string.sub(s, i, j)` - extracts a substring from `s` starting at `i` and ending at `j`
  * `string.upper(s)` - converts all characters in `s` to uppercase
 
##### Numbers

Results that are not integers are decimals, with up to 15 digits, that rules can compare and sum as any other number:
`@expr("1/4")` is `0.25`, and `@expr(21.5, "/2")` is `10.75`.

Results that are integers are:
* decimals, if there is a decimal among the arguments: `@expr(21.5, "*2")` is `43.0`, as `21.5*2` in a rule (but `math.floor`, `math.ceil` and `//` between integers give integers);
* integers, otherwise: `@expr("6/2")` is `3`.

For example, the following program
```asp
pi(@expr("math.pi")).
two_pi(@expr("2 * math.pi")).
greater :- pi(PI), two_pi(PI2), PI2 > PI.
equal :- pi(PI), two_pi(PI2), @expr("math.abs(2 * ", PI, " - ", PI2, ") <= 0.000001") == true.

% strict equality is usually not a good idea with the results of these functions
equal'(@exprf("%.9f == 2 * %.9f", PI2, PI)) :- pi(PI), two_pi(PI2).
```
has answer set
```asp
pi(3.14159265358979).
two_pi(6.28318530717959).
greater.
equal.
equal'(false).
```

Expressions are evaluated with the numbers of Lua, that have about 15 digits.
The operations of rules are exact, instead: prefer `X*2` to `@expr(X, "*2")` if there is no need of the functions of Lua.
An integer with more than 64 bits among the arguments is an error.

##### Recipes of version 1

In version 1 of ASP Chef decimals were given as `real("21.5")`. They are still accepted, and give results of the same kind:
`@expr(real("21.5"), "/2")` is `real("10.75")`. Rules cannot compare or sum them without `@expr`.
The results without a decimal value are still `real("inf")`, `real("-inf")` and `real("nan")`.
