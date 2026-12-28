The **Regex Substitution** operation finds and replaces a pattern in an encoded text.

The text is in atoms `__base64__("...")`, and is encoded again in the same predicate; the other atoms are not changed. The pattern is a regular expression of JavaScript, and `$1`, `$2`... in the replacement are the groups that it found.

**Without the flag `g`, only the first match is replaced.** With an empty pattern, nothing changes.

[Open an example](/example/RegexSubstitution)

§§§§

#### Example

From the text
```text
Rossi, Anna
Verdi, Bruno
```
the pattern `(\w+), (\w+)` with the flag `g`, and the replacement `person("$2","$1").`, give
```asp
person("Anna","Rossi").
person("Bruno","Verdi").
```
which a **Decode Input** or a **Search Models** can read as facts.

#### Options

- **Decode/Encode** (default `__base64__`): the predicate with the text.
- **Pattern**: the regular expression, and after the second `/` its flags (none by default). The most useful are `g` (all the matches), `i` (upper and lower case are the same), `m` (`^` and `$` are for each line) and `s` (`.` is also a newline). See the [documentation of regular expressions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions).
- **Replacement**: `$1` is the first group, `$<name>` a group with a name, `$&` the whole match, and `$$` the character `$`. If it is empty, the matches are removed.

In the pattern and in the replacement, `\t`, `\n` and `\r` are a tab, a newline and a carriage return.

#### When to use it

- To rename a predicate in rules from **GitHub**: `\bedge\(` with `g`, replaced by `link(`.
- To clean a CSV before **Parse CSV**, e.g., to remove a comment: `^#.*\n` with `gm`.

A pattern that is not valid stops the recipe with the error `Invalid regular expression`.

To choose atoms by a pattern, use **Filter**.
