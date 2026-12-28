The **List GitHub** operation lists the files in a public folder of GitHub, and adds their URLs to each model.

Each URL is Base64-encoded in an atom of **Predicate** (default `__base64__`). The content of the files is not read: for it, add **GitHub** with URL `*` after this ingredient.

The URL has the form `https://github.com/user/repo/tree/version/directory/`. With `*`, the URLs of the folders are taken from the atoms of **Predicate**.

**Filter** is a regular expression, and keeps only the URLs that match it: for example, `\.lp$` for the programs. Folders inside the folder are listed too, but not opened: use a filter to skip them.

[Open an example](/example/ListGitHub)

§§§§

#### Example

With URL `https://github.com/potassco/clingo/tree/master/examples/gringo/toh/` and filter `\.lp$`, there are two atoms, with the encoding of
```
https://github.com/potassco/clingo/blob/master/examples/gringo/toh/tohE.lp
https://github.com/potassco/clingo/blob/master/examples/gringo/toh/tohI.lp
```
**Output Encoded Content** shows them as text.

#### Options

- **Predicate** (default `__base64__`): wraps each URL.
- The URL (default empty): the address of a folder, or `*`. If it is empty, the input does not change.
- **Filter** (default empty, that is, everything): upper and lower case are the same, and the whole URL is searched. So, `test` also matches a file in a folder `tests`; `/test[^/]*$` looks only at the name of the file.

The version in the URL is a branch, a tag or a commit; `HEAD` is the default branch.

#### What to do with the list

- **GitHub** with URL `*`: replaces each URL with the content of the file. Folders are not files: filter them out.
- **@config/Register Javascript** and **@config/Register Python**: register the operations in the files.
- **Open URLs**, with the same predicate: gives a button for each file.

#### Limits and cache

Without a token, GitHub accepts 60 requests per hour from a network. After that, the list is taken from jsDelivr, which may be some hours behind; the URLs in the list are then of jsDelivr, and **GitHub** accepts them if it takes them from the model.

If GitHub refuses the request, and there is a **GitHub API Token** in the **Options** of ASP Chef, you are asked whether the recipe can use it to read that repository.

The list is remembered for 5 minutes, or until you reload the recipe (key `R`). **Set HTTP Cache Policy** can change this.
