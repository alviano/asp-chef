The **@config/Register Python** operation saves Python code in your browser as new operations, for all your recipes.

The code comes from an `https` address (**URL(s)**), or from predicates in input: `__url__` for addresses, `__local__` for the code itself, both Base64-encoded (use **Encode**). It is written as for **@preview/Python**, and must also give its name. The operation is called `&py-PREFIX/NAME`.

**Important!** Nothing is registered until you click **Register**. The new operations are in the list of operations when you reload the page or write in its filter.

**Attention!** The code reads your models: register only code that you trust.

The input is forwarded as it is.

§§§§

#### The code

It has the format of the code of **@preview/Python**, and must answer to `"DESCRIBE"` with its name. Documentation (Markdown) and options are optional, but suggested:
```python
if options == "DESCRIBE":
    return {
        "name": "Multiply",
        "doc": "The **Multiply** operation multiplies the argument of `val/1`.",
        "options": ["Factor|number|a number|10"],
    }
factor = int(options["Factor"])
return [[{"str": f"val({atom.terms[0].number * factor})"} if atom.predicate == "val" else atom for atom in model]
        for model in input]
```
With the prefix `user`, this is the operation `&py-user/Multiply`. Without a name, there is an error and nothing is registered.

To ask the code for its name, **Register** starts Python: it takes a few seconds, and the first time it downloads about 6 MB. The libraries that the code imports are downloaded, too.

#### Options

- the prefix, after **&py-** (default `user`): it groups your operations. It cannot be empty.
- **URL(s)** (default `__url__`): an address, or a predicate. Each atom of the predicate has one or more addresses, one per line.
- **Local** (default `__local__`): a predicate whose atoms have the code.

Addresses of files on GitHub and notes on HackMD can be the ones of the page: ASP Chef finds the text.

#### Recipes that use the operation

The code is not in the links of your recipes: who opens them must register the same operation, otherwise the recipe stops there with `Unknown operation`. To share a recipe with everyone, use **@preview/Python**.

Only version 2 of ASP Chef has these operations.

#### Updates

The saved code changes only if you accept. When ASP Chef starts, it looks for updates of the files on the web. If there is one, a notice asks what to do:
- **Update**: the new code is saved and used, also in the open recipe.
- **Skip this one**: you are asked again only if the file changes again.
- **Keep this version**: no more checks. Register the operation again to have the last version, and the checks.

If you allowed your GitHub token to read a private file when you registered it, the token is used also for these checks, and only for that file.

If you use ASP Chef in several tabs, reload the page before you register: an old page has an old list of the registered operations.

To remove operations, use **@config/Unregister Python**.
