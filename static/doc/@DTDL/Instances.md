The **@DTDL/Instances** operation fetches digital twin instances from Azure Digital Twins, displays them in an interactive panel, and emits their data as ASP facts.

The operation reads configuration from a predicate produced by **@DTDL/Config** and, optionally, DTDL model facts produced by **@DTDL/Parse** to determine which properties are writable.

The following options are available:

- **predicate_config**: predicate from which to read the ADT configuration (default: `__dtdl_azure_config__`).
- **predicate_dtdl**: predicate containing Base64-encoded DTDL facts produced by **@DTDL/Parse** (default: `__base64__`). Used to identify writable properties.
- **predicate_output**: prefix for the predicates of the twin facts (default: `dtdl_`).
- **label_predicates**: comma-separated predicates of the input (e.g., `alert/2, anomaly/1`; default empty) whose atoms mentioning a twin ID are shown as badges of that twin (the first string argument after the ID is used as label).
- **rules**: ASP rules written in the **Rules** tab (default empty), saved with the recipe.

The panel has four tabs:

- **Instances**: table view of all fetched twins, showing `$dtId`, model, and scalar property values.
- **Edit**: form to select a twin and edit its scalar properties. Read-only properties (not declared `writable: true` in the DTDL model) are shown with a lock icon and cannot be modified. Changes are pushed to Azure DT via JSON Patch on clicking **Push to Azure**.
- **Rules**: ASP rules reasoning over the twin facts; press **Run Rules** to compute the derived facts (shown as badges of the twins).
- **Raw ASP**: the ASP facts describing the current set of twins.

The operation does not automatically fetch twins — press **Refresh** to load or reload twins from Azure Digital Twins.

The input is passed through unchanged; if **Run Rules** derived some facts, they are appended as an extra model (the output is the input models followed by a model with the derived facts).
Only the derived facts are emitted: the twin facts (those whose predicate starts with the prefix `dtdl_`) are not.

The twin facts have the following structure:

```asp
dtdl_instance("twinId", "dtmi:example:Model;1").
dtdl_property_value("twinId", "propertyName", value).
dtdl_relationship("sourceId", "relName", "targetId").
```

When **Fetch relationships** is enabled, the component also fetches twin-to-twin relationships from Azure Digital Twins and emits them as `dtdl_relationship/3` facts. Each fact encodes the source twin ID, the relationship name, and the target twin ID.

§§§§

Typical pipeline:

```
@DTDL/Register Azure Key → @DTDL/Config → @DTDL/Parse → @DTDL/Instances
```

Use **@DTDL/Parse** before **@DTDL/Instances** to enable writable-property detection. Without it, all scalar properties will be shown as editable.

After pressing **Refresh**, the `dtdl_instance/2` and `dtdl_property_value/3` facts can be processed by the rules in the **Rules** tab.

For example, to find all twins of a specific model and the hot ones:

```asp
target(T) :- dtdl_instance(T, "dtmi:com:example:Thermostat;1").
alert(T, "hot") :- dtdl_property_value(T, "temperature", V), V > 25.
```

Values are numbers, also if they are decimals (`21.5`): compare and sum them as the others. A value like `21.0` is given as `21`.
The functions `@expr` and `@exprf` can be used in the rules (see **Lua Expression @-terms**).
(In version 1 of ASP Chef decimals were `real("21.5")`, that had to be compared with `@expr`: such rules still work.)

After pressing **Run Rules**, the derived `target/1` and `alert/2` facts are emitted in an extra model, to be processed by downstream ingredients.
