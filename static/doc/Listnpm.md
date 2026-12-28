The **List npm** operation lists the files in a folder of a public npm package, and adds their URLs to each model.

Each URL is Base64-encoded in an atom of **Predicate** (default `__base64__`), for example for **@config/Register Javascript**. The content of the files is not read.

The URL has the form `https://cdn.jsdelivr.net/npm/package@version/directory/`, and ends with a slash: write its parts in **Make URL**, and press **Use**.

**Filter** is a regular expression, and keeps only the URLs that match it: for example, `\.js$` for JavaScript files. If the package or the folder does not exist there is no error, and nothing is added.

[Open an example](/example/Listnpm)

§§§§

#### Example

With URL `https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/` and filter `land.*\.json$`, there are three atoms, with the encoding of
```
https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-10m.json
https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-50m.json
https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json
```
**Output Encoded Content** shows them as text.

#### Options

- **Predicate** (default `__base64__`): wraps each URL.
- The URL (default empty): if it is empty, the input does not change.
- **Filter** (default empty, that is, everything): upper and lower case are the same, and the whole URL is searched, with the name of the package. Folders are in the list too, with a slash at the end, but are not opened.

#### What to do with the list

- **@config/Register Javascript**: registers all the JavaScript operations of a package.
- **Open URLs**, with the same predicate: gives a button for each file.

To read one of the files, use **npm** with its URL. For the folders of a repository, use **List GitHub**.
