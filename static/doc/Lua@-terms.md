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

Use Lua for what is hard to write in rules: dates, texts, numeric functions. For common functions there is no need to write code: see **Lua String @-terms** and **Lua Expression @-terms**.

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
