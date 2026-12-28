The **@DTDL/Config** operation adds the address of an Azure Digital Twins instance to each model in input, for **@DTDL/Instances**.

- **Endpoint**: the address of the instance, for example `https://myadt.api.weu.digitaltwins.azure.net`. Other sites are refused, so that your Azure token is not sent to them.
- **API Version** (default `2023-10-31`).
- **Model Filter** (default empty, that is, all the twins): only the twins of a DTDL model, for example `dtmi:com:example:Thermostat;1`.

This ingredient does not connect to Azure: a wrong address gives an error in **@DTDL/Instances**. The credentials are not here: use **@DTDL/Register Azure Key**.

§§§§

#### Where to put it

```text
@DTDL/Register Azure Key → @DTDL/Config → @DTDL/Instances
```

To know which properties of the twins can be changed, add also the DTDL definition: **Encode** and **@DTDL/Parse**, before **@DTDL/Instances**.

#### Output

There is an atom for each field with a value:

```asp
__dtdl_azure_config__(endpoint,"https://myadt.api.weu.digitaltwins.azure.net").
__dtdl_azure_config__(api_version,"2023-10-31").
__dtdl_azure_config__(model_filter,"dtmi:com:example:Thermostat;1").
```

The other atoms are not changed.

**Predicate** (default `__dtdl_azure_config__`) is the name of these atoms. If you change it, change also the option `predicate_config` of **@DTDL/Instances**.

#### The address

In the Azure Portal it is the **Host name** of the resource. You can write it with or without `https://`; it must end with `.digitaltwins.azure.net`.
The filter takes also the twins of the models that extend the given one.
