The **Input Union** operation joins the models in input in a single one, with the atoms that are in at least one of them.

An atom that is in many models is given once. The output is always one model.

It joins the models that you already have. To know what is true in some answer set of a program, **Union** is faster: it does not need all of them.

[Open an example](/example/InputUnion)

§§§§

#### Example

The three models
```asp
buy(milk). buy(bread).
§
buy(bread). buy(eggs).
§
buy(milk). buy(apples).
```
become
```asp
buy(milk).
buy(bread).
buy(eggs).
buy(apples).
```

If there are no models in input, the output is an empty model.

#### Common mistakes

Models that are alternatives can give something without a meaning when joined: from two colourings of a map, a country has two colours. To know which model an atom comes from, use **Merge**.

#### Other operations

- **Input Intersection** gives the atoms that are in all the models.
- **Restore** with **Add to the input** joins each model with the stored ones, and does not put all of them in one.
