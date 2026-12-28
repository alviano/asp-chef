**Deprecated**: errors are not in the output of an ingredient any more. The recipe stops at an error; to go on without the models that failed, choose *Go on if it fails* in the menu **···** of the ingredient that can fail.

The **@deprecated/Remove Errors** operation is for recipes that already have it: some errors of the ingredients above it do not stop the recipe.

The errors to be ignored are those that match a regular expression (case-insensitive); if it is empty (the default), all errors are ignored.

§§§§

The models that failed are left out, and the recipe goes on with the others. The error is still shown on the ingredient that failed.

#### The regular expression

- empty (the default) or `.*`: all errors;
- `timeout`: only those with "timeout" in the message;
- `not found`: only those with "not found" in the message, as for a file that is not on GitHub.

The other errors stop the recipe.

It works for all the ingredients above, up to the start of the recipe, but not for an error in the input. A skipped **@deprecated/Remove Errors** ignores nothing.

#### In a new recipe

If a file is optional, choose *Go on if it fails* on the ingredient that downloads it. It applies to that ingredient only, so that the errors of the others are not hidden.
