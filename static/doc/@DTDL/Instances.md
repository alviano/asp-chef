The **@DTDL/Instances** operation shows the twins of an Azure Digital Twins instance, lets you change their properties, and runs ASP rules on them.

It needs **@DTDL/Register Azure Key** and **@DTDL/Config** before it. Nothing is loaded by itself: press **Refresh**.
Turn on **Fetch relationships** before, to have also the relationships.

In the **Rules** tab, write rules on `dtdl_instance/2`, `dtdl_property_value/3` and `dtdl_relationship/3`, and press **Run Rules**.
The derived atoms are added to the output as one more model, after those in input, which are not changed.
The atoms of the twins are not in the output: derive those that you need.

§§§§

#### Where to put it

```text
@DTDL/Register Azure Key → @DTDL/Config → Encode → @DTDL/Parse → @DTDL/Instances
```

**Encode** has the DTDL definition of the twins. With **@DTDL/Parse** it is optional: it says which properties are writable. Without it, all of them can be edited, and Azure refuses the changes that are not allowed.

#### Tabs

- **Instances**: the twins with their model and their simple values (texts, numbers, booleans). Search, sort by a column, **Group by model**, or click a twin to see its atoms. **Export** saves the table in CSV or JSON.
- **Relationships**: from a twin to another.
- **Edit**: choose a twin, change its values and press **Push to Azure**. The changes are shown, and sent only after you confirm. Read-only properties have a lock.
- **Rules**: they are saved with the recipe.
- **Raw ASP**: the atoms of the twins.

#### Rules

The atoms of the twins are

```asp
dtdl_instance("room1", "dtmi:com:example:Thermostat;1").
dtdl_property_value("room1", "temperature", 26.5).
dtdl_relationship("room1", "nextTo", "room2").
```

For example, these rules find the thermostats, and those that are hot:

```asp
target(T) :- dtdl_instance(T, "dtmi:com:example:Thermostat;1").
alert(T, "hot") :- dtdl_property_value(T, "temperature", V), V > 25.
```

After **Run Rules** the output has a model with `target("room1").` and `alert("room1","hot").`, and the twin has the badges *target* and *hot*.

- The rules see only the atoms of the twins, not those of the models in input.
- Only the first answer set is used. If there is none, *UNSATISFIABLE* is shown.
- Decimals are numbers: compare and sum them as the others. A value as `21.0` is given as `21`. Objects and arrays are left out.
- You can also use `@expr` and `@exprf` (see **Lua Expression @-terms**). Rules of version 1, where a decimal was `real("21.5")` to compare with `@expr`, still work.
- The derived atoms are not saved: after you open the recipe again, press **Refresh** and **Run Rules**.

#### Options

They have no field in the ingredient, but for the rules:

- `predicate_config` (default `__dtdl_azure_config__`): the predicate of **@DTDL/Config**.
- `predicate_dtdl` (default `__base64__`): the predicate of the facts of **@DTDL/Parse**.
- `predicate_output` (default `dtdl_`): how the names of the predicates of the twins start. Derived atoms with this prefix are not in the output.
- `label_predicates` (default empty): predicates of the input to show as badges of the twins, as `alert/2, anomaly/1`. An atom is shown beside the twin whose ID is one of its arguments; the text is the first string after the first argument, or the name of the predicate.
- `rules` (default empty): those of the **Rules** tab.

#### Errors

- *Endpoint not configured*: there is no **@DTDL/Config** before this ingredient, or its predicate is another one.
- *No Azure credentials found*: use **@DTDL/Register Azure Key**.
- *The endpoint must be https://...*: the address in **@DTDL/Config** is not one of Azure Digital Twins.
