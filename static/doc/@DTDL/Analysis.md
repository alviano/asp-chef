The **@DTDL/Analysis** operation shows a report on the structure of a digital twin: how many elements it has, how its interfaces are connected, and what could be designed better.

Put it after **@DTDL/Parse**, whose facts it reads from `__base64__`.
The report is computed in the browser, without a server, and can be downloaded in JSON or YAML.

It is only shown: it does not add atoms to the output, and `__base64__` is removed from it. To go on with the facts of the digital twin, put your ingredients before this one.

[Open an example](/example/@DTDL/Analysis)

§§§§

#### The report

- A line at the top says how many design issues were found; it is *VALID* if there are none.
- **Statistics**: the number of interfaces, relationships, properties, telemetries and commands.
- **Hub Interfaces**: those with at least 3 relationships that start from them.
- **Communication Paths**: from an interface to another by means of relationships, up to 3 hops (1 is a direct relationship). The same pair is there once for each length.
- **Design Issues**, listed below.
- **Other**: interfaces with a telemetry named `temperature`, and pairs of interfaces with telemetries of the same name.

#### Design issues

- **Cyclic Dependency**: two interfaces reach each other.
- **Inconsistent Telemetry Schema**: two interfaces have a telemetry with the same name, and different types.
- **Isolated Interface**: no relationship starts from it or arrives to it.
- **High Fan Out**: more than 5 relationships start from an interface.
- **Deep Extends Chain**: more than 3 levels of `extends`.

They are suggestions: a digital twin with issues can be correct. For mistakes, as a reference to an interface that does not exist, use **@DTDL/Debug**.

#### The example

The digital twin of a car park has 5 interfaces, 4 relationships, 3 properties, 4 telemetries and 2 commands.
`CarPark;1` is a hub, with 3 relationships, and reaches `Display;1` directly and by means of `Gate;1` (2 hops).
There are two issues: `Charger;1` is isolated, and the telemetry `battery` is `integer` in `Display;1` and `double` in `Spot;1`.

#### Notes

- The options are `predicate` (default `__base64__`), the predicate of the facts, and `prefix`, which is not used.
- Leave **Prefix** empty in **@DTDL/Parse**, or all the numbers are 0.
- With more models in input, their reports are mixed: use **Select Model** to choose one.
- For other measures, write rules in **Search Models** after **@DTDL/Parse**.
