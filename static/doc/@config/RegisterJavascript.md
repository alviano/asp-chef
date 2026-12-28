The **@config/Register Javascript** operation saves JavaScript code in your browser as new operations, for all your recipes.

The code comes from an `https` address (**URL(s)**), or from predicates in input: `__url__` for addresses, `__local__` for the code itself, both Base64-encoded (use **Encode**). It is written as for **Javascript**, and must also give its name. The operation is called `&js-PREFIX/NAME`.

**Important!** Nothing is registered until you click **Register**. The new operations are in the list of operations when you reload the page or write in its filter.

**Attention!** The code reads your models: register only code that you trust.

The input is forwarded as it is.

§§§§

#### The code

It has the format of the code of **Javascript**, and must answer to `"DESCRIBE"` with its name. Documentation (Markdown) and options are optional, but suggested:
```javascript
if (options === "DESCRIBE") {
    return {
        name: "Multiply",
        doc: "The **Multiply** operation multiplies the argument of `val/1`.",
        options: ["Factor|number|a number|10"]
    };
}
const factor = Number(options.Factor);
return input.map(model => model.map(atom => atom.predicate !== "val" ? atom :
    { str: `val(${atom.terms[0].number * factor})` }));
```
With the prefix `user`, this is the operation `&js-user/Multiply`. Without a name, there is an error and nothing is registered.

#### Options

- the prefix, after **&js-** (default `user`): it groups your operations. It cannot be empty.
- **URL(s)** (default `__url__`): an address, or a predicate. Each atom of the predicate has one or more addresses, one per line.
- **Local** (default `__local__`): a predicate whose atoms have the code.

Addresses of files on GitHub and notes on HackMD can be the ones of the page: ASP Chef finds the text. An address that starts with `http:` is ignored.

#### Recipes that use the operation

The code is not in the links of your recipes: who opens them must register the same operation, otherwise the recipe stops there with `Unknown operation`. To share a recipe with everyone, use **Javascript**.

#### Updates

The saved code changes only if you accept. When ASP Chef starts, it looks for updates of the files on the web. If there is one, a notice asks what to do:
- **Update**: the new code is saved and used, also in the open recipe.
- **Skip this one**: you are asked again only if the file changes again.
- **Keep this version**: no more checks. Register the operation again to have the last version, and the checks.

If you allowed your GitHub token to read a private file when you registered it, the token is used also for these checks, and only for that file.

If you use ASP Chef in several tabs, reload the page before you register: an old page has an old list of the registered operations.

To remove operations, use **@config/Unregister Javascript**.
