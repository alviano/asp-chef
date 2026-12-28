The **Python** operation runs Python code on all the models in input, and gives the models that the code returns.

The code is the body of a function with arguments `input` (a list of models) and `options`. A model is a list of atoms; an atom has `predicate`, `terms` and `str`. The code must `return` a list of models, whose atoms need only `str`:
```python
return [[*model, {"str": f"size({len(model)})"}] for model in input]
```

The atoms in input are lost if the code does not return them. Python runs in your browser, apart from the page, for at most 5 seconds (more with **Set Timeout**). The first run downloads it (about 6 MB).

[Open an example](/example/@preview/Python)

§§§§

Use this operation for what is hard to write in ASP: dates, texts, numeric functions, graphs, data in unusual formats. With no code, the input is forwarded. **Javascript** does the same with JavaScript, and starts faster.

#### Input

For the atom `p(1,"a",1.5,f(b))`:

| Python | Value |
|---|---|
| `atom.predicate` | `"p"` |
| `atom.str` | `'p(1,"a",1.5,f(b))'` |
| `atom.terms[0].number` | `1` |
| `atom.terms[1].string` | `"a"` (without the quotes) |
| `atom.terms[2].number` | `1.5` |
| `atom.terms[3].functor` | `"f"`, and its arguments are in `atom.terms[3].terms` |
| `atom.strongly_negated` | `None` (`True` for `-p(1)`) |

Every term has `str`, and one of `number`, `string` or `functor`; the others are `None`. A constant is a `functor` with no `terms`; a tuple has an empty `functor`. Numbers are `int` or `float`: `1.0` is a `float`.
Atoms and terms are dictionaries: `atom["str"]` is the same as `atom.str`.

#### Output

Only `str` is read, and it must be an atom, without the final dot. Put strings between double quotes.
The number of models can change: `return [[atom for model in input for atom in model]]` gives one model with all the atoms, `return []` gives no model.

Example: the sum of the values of `val/1` in each model.
```python
def total(model):
    return sum(atom.terms[0].number for atom in model if atom.predicate == "val")

return [[{"str": f"total({total(model)})"}] for model in input]
```
From `val(3). val(4). § val(10). other(1).` it gives
```asp
total(7).
§
total(10).
```

#### Options of your code

The code can have options, shown as fields above it. ASP Chef asks for them by running the code with `options` equal to `"DESCRIBE"`:
```python
if options == "DESCRIBE":
    return {
        "name": "Multiply",
        "doc": "Multiplies the argument of `val/1`.",
        "options": ["Factor|number|a number|10"],
    }
factor = int(options["Factor"])
return [[{"str": f"val({atom.terms[0].number * factor})"} for atom in model if atom.predicate == "val"]
        for model in input]
```

Each option is a string `NAME|TYPE|PLACEHOLDER|DEFAULT`, and its value is in `options["NAME"]`. Values are strings, also for numbers: hence `int(...)` above. Only `bool` options are `True` or `False`, and are shown as a button. The types are those of **Javascript**.

#### Libraries

The standard library is there. The libraries of [Pyodide](https://pyodide.org/en/stable/usage/packages-in-pyodide.html), as `numpy`, `pandas`, `networkx` and `sympy`, are downloaded when the code imports them. Others, if they are written only in Python, can be installed by the code:
```python
import micropip
await micropip.install("inflect")
import inflect
```
This time counts for the timeout; the time to load Python and the libraries of Pyodide does not.

To solve programs use **Search Models** and the like: the clingo of Pyodide is another version.

The code cannot access the page, nor your files. What it prints goes to the console of the browser.

#### Errors

An error stops the recipe, and its line is marked in the code. If the code returns something else, the error says what is wrong: `The code returned nothing (is a return statement missing?)`, or which model or atom is not as it must be.

Each run has new variables, but the modules imported before are the same, with what the code changed in them.

The result is reused until something changes in the ingredient or above it. If the code reads data from the web, or uses random numbers or the current time, add **Invalidate Cache** above it.

To use the same code in many recipes as an operation with its own name, see **@config/Register Python**.
