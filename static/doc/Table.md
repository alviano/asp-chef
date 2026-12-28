The **Table** operation shows each model in a table, with a row for each atom.

The first column is the predicate, the others (**Arg#1**, **Arg#2**...) are its arguments. Write in **Search** to see only the rows that match.

The arrows in the first row sort the atoms: they add a **Sort by Predicate or Argument** ingredient before this one.

The input is forwarded unchanged: the search changes only what you see.

[Open an example](/example/Table)

§§§§

#### Options

- **Search bar**, **Model numbers** and **Sort buttons** are shown by default, and can be hidden. Without the sort buttons, the names of the columns are hidden too.
- The text in **Search** is stored in the recipe. It is a regular expression, searched in the whole atom, and upper and lower case are the same: `^item` gives the atoms whose predicate begins with `item`, and `milk|eggs` those with one of the two words.

#### Notes

- Atoms with different predicates are in the same table. To have a table for one predicate only, add **Select Predicates** before this ingredient, or search for it.
- An empty model is shown as `EMPTY`.
- With many atoms, the table shows the first 500 rows, and a button for more.
- The tables scroll when they are taller than 500 pixels: drag the line below them to change this height.

For other titles, filters on columns, or a file to download, use **Tabulator**. For a table in a text, use **Markdown**.
