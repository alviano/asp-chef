The **@preview/Image Capture** operation takes a picture of what is shown by the ingredient above it, and adds it to each model.

The picture is a PNG, Base64-encoded in an atom of **Output Predicate** (default `__png__`). Press **Store Image** to take it, or write a delay in **Auto capture delay (ms)** to take it at each run of the recipe.

Before the first picture, the input is forwarded unchanged. It works only in the browser, with the recipe in view.

§§§§

#### Use the picture

**Markdown** shows the picture with a mustache query:
```markdown
{{= png(X) : __png__(X) }}
```

#### Options

- **Crop**, with **left**, **right**, **top** and **bottom** (default empty): the pixels to remove from each side.
- **Output Predicate** (default `__png__`): wraps the picture. If it is empty, nothing is added.
- **Auto capture delay (ms)** (default 0, that is, off): how long to wait, at each run, before taking the picture. Charts with an animation need some hundreds of milliseconds: a short delay gives a picture that is not complete.

**Clear Image** removes the picture from the output; it is not available with the automatic capture.

#### Notes

- The picture is not stored in the recipe: take it again after you reload the page.
- The picture is a long atom: avoid **Search Models** on it, if you don't need it.
