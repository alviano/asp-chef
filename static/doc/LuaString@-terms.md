The **Lua String @-terms** operation extends models in input with some encoded Lua content.

The definitions are base64 encoded and wrapped by predicate `__base64__`.

The name of the unary predicate `__base64__` can be specified in the recipe. 
Moreover, the prefix of the @-terms defined by this operation can be customized.

The provided @-terms target string manipulation. 
Details are provided in the extended documentation.

§§§§

#### Implemented @-terms

##### String Concatenation
* `@string_join(sep, ...)` - concatenates two or more strings using the provided separator
* `@string_concat(...)` - shortcut for `@string_join("", ...)`

##### String Length
* `@string_len(s)` - returns the length of the string `s`

##### String Substring
* `@string_sub(s, i, j)` - returns a substring of `s` starting at index `i` and ending at index `j`

##### String Pattern Matching
* `@string_find(s, pattern, init)` - finds the first occurrence of `pattern` in `s` starting at index `init`
* `@string_match(s, pattern, init)` - returns the first capture of `pattern` in `s` starting at index `init`
* `@string_gmatch(s, pattern)` - returns an iterator function that returns each capture of `pattern` in `s`
* `@string_gsub(s, pattern, repl)` - replaces each occurrence of `pattern` in `s` with `repl`

##### String Conversion
* `@string_byte(s, i)` - returns the byte value of the character at index `i` in `s`
* `@string_char(byte)` - returns a string containing the character represented by `byte`
* `@string_tonumber(s, base)` - converts `s` to a number using the given `base` (default is 10)
* `@string_tostring(value)` - converts `value` to a string

##### String Formatting
* `@string_format(format, ...)` - formats a string using the given format string and arguments
* `@string_rep(s, n)` - returns a string consisting of `n` repetitions of `s`

##### String Utility
* `@string_lower(s)` - returns a copy of `s` with all characters converted to lowercase
* `@string_upper(s)` - returns a copy of `s` with all characters converted to uppercase
* `@string_reverse(s)` - returns a copy of `s` with the characters in reverse order
* `@string_double_quote(s)` - returns a copy of `s` surrounded by double quotes


Decimals are written with all their digits by `@string_concat`, `@string_join` and `%s`: `@string_concat(1.5, " m")` is `"1.5 m"`.
Real numbers of version 1 of ASP Chef, in the format `real("NUMBER")`, are accepted, too.
So, for example, the program
```asp
fact(@string_format("%f is an approximation of pi", real("3.1415926535898"))).
```
has answer set
```asp
fact("3.141593 is an approximation of pi").
```