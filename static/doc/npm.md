The **npm** operation reads a file of a public npm package from jsDelivr, and adds its content to each model.

The content is Base64-encoded in an atom of **Predicate** (default `__base64__`), ready for **Search Models** (as rules), **JSON Path Plus**, **Markdown** and similar operations.

The URL has the form `https://cdn.jsdelivr.net/npm/package@version/file`: write package, version and file in **Make URL**, and press **Use**. Write the version, or the recipe may change when the package does.

If the file does not exist there is no error: the content is the message of jsDelivr.

[Open an example](/example/npm)

§§§§

#### Example

The URL `https://cdn.jsdelivr.net/npm/periodic-table@0.0.8/data.json` gives a JSON with the chemical elements. After it, **JSON Path Plus** with query `$[:10].name` and output predicate `element` gives
```asp
element("Hydrogen").
element("Helium").
element("Lithium").
```
and seven more atoms.

#### Options

- **Predicate** (default `__base64__`): wraps the content of the file.
- The URL (default empty): if it is empty, the input does not change. Names with a scope are fine: `https://cdn.jsdelivr.net/npm/@user/rules@1.0.0/rules.lp`.

The URL cannot be `*`, unlike in **GitHub**: to read several files, add several ingredients.

#### Common mistakes

- `invalid URL, must point to https://cdn.jsdelivr.net`: the pages of `www.npmjs.com` are not files.
- An error in the next ingredient, about a syntax that you did not write: the file was not found, and the content is a text like `Couldn't find the requested release version 99.0.1.` Look at it with **Output Encoded Content**.

Files with a version never change, so the browser keeps them. For the others, **Set HTTP Cache Policy** can ask for a fresh copy. **List npm** lists the files of a package.
