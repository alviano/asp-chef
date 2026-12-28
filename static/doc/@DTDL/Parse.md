The **@DTDL/Parse** operation translates a digital twin defined in DTDL v4 to ASP facts.

The definition is JSON, Base64-encoded in `__base64__` (option **Predicate**): paste it in **Encode**. It is one interface, or a list of interfaces.
The facts take its place, as a single Base64-encoded text in the same predicate.
**Search Models** decodes them, so its rules can use `interface/1`, `has_property/3`, `has_telemetry/3`, `has_relationship/3` and so on.

If the definition is not valid DTDL v4, the ingredient gives an error.
With **Prefix**, the names of the predicates start with a text of your choice.

[Open an example](/example/@DTDL/Parse)

§§§§

#### From DTDL to facts

With this content in **Encode**

```json
{
  "@context": "dtmi:dtdl:context;4",
  "@id": "dtmi:com:example:Thermostat;1",
  "@type": "Interface",
  "displayName": "Thermostat",
  "contents": [
    { "@type": "Telemetry", "name": "temp", "schema": "double" },
    { "@type": "Property", "name": "setPointTemp", "writable": true, "schema": "double" }
  ]
}
```

then **@DTDL/Parse**, and **Search Models** without rules, the output is

```asp
interface("dtmi:com:example:Thermostat;1").
displayName("dtmi:com:example:Thermostat;1","Thermostat").
has_telemetry("dtmi:com:example:Thermostat;1","temp",("dtmi:com:example:Thermostat;1","temp")).
telemetry(("dtmi:com:example:Thermostat;1","temp")).
schema(("dtmi:com:example:Thermostat;1","temp"),"double").
schema(("dtmi:com:example:Thermostat;1","setPointTemp"),"double").
has_property("dtmi:com:example:Thermostat;1","setPointTemp",("dtmi:com:example:Thermostat;1","setPointTemp")).
property(("dtmi:com:example:Thermostat;1","setPointTemp")).
writable(("dtmi:com:example:Thermostat;1","setPointTemp")).
```

An interface is identified by its `@id`, and an element of an interface by the pair `(INTERFACE, NAME)`. Join the facts on these terms:

```asp
% the properties that can be changed, with their type
can_set(I,N,S) :- has_property(I,N,P), writable(P), schema(P,S).
#show can_set/3.
```

gives `can_set("dtmi:com:example:Thermostat;1","setPointTemp","double").`

#### The predicates

| Facts | Meaning |
| :--- | :--- |
| `interface(I)`, `extends(I,J)` | An interface, and the one that it extends |
| `has_property(I,NAME,E)`, `has_telemetry(I,NAME,E)`, `has_command(I,NAME,E)`, `has_relationship(I,NAME,E)`, `has_component(I,NAME,E)` | The elements of an interface; there are also `property(E)`, `telemetry(E)`, `command(E)`, `relationship(E)` and `component(E)` |
| `schema(E,S)` | The type of a property or a telemetry, or the interface of a component |
| `writable(E)` | A property or a relationship that can be changed |
| `target(E,I)`, `minMultiplicity(E,N)`, `maxMultiplicity(E,N)` | Of a relationship |
| `command_request(E,S)`, `command_response(E,S)`, `nullable_command_request(E)`, `nullable_command_response(E)` | Of a command |
| `displayName(X,TEXT)`, `description(X,TEXT)`, `comment(X,TEXT)` | Of an interface or an element; if there are more languages, English, or else the first one |
| `semantic_type(E,TYPE)`, `unit(E,UNIT)`, `context_extension(ID)` | With the extensions of DTDL, as quantitative types |
| `array(S,T)`, `map(S,T)`, `enum(S,T)`, `enum_value(S,NAME,VALUE)`, `object(S)`, `has_field(S,NAME,T)` | Types with a structure |

A type with a structure and without `@id` is named by the pair of its owner and a constant: for a property `place` of the interface `I`, it is `(I,place)`, while the property is `(I,"place")`.

#### Options

- **Predicate** (default `__base64__`): the predicate of the definition, and of the facts.
- **Prefix** (default empty): with `dt_`, the facts are `dt_interface(...)`, `dt_has_property(...)`... It avoids conflicts with your own predicates. Leave it empty if the next ingredient is **@DTDL/Analysis**, **@DTDL/Debug**, **@DTDL/Query** or **@DTDL/Instances**, which do not know the prefix.

#### Mistakes

- The JSON can be relaxed (comments, a comma after the last item), but its content must follow the [definition of DTDL v4](https://github.com/Azure/opendigitaltwins-dtdl/blob/master/DTDL/v4/DTDL.v4.md). Otherwise the error is a list, where `instancePath` says where the problem is: for example, `must have required property '@id'`.
- `@context` must be `dtmi:dtdl:context;4`, alone or as the first of a list: models of version 2 or 3 are refused.
- `unit` must be a text, as `"unit": "degreeCelsius"`, and not an object.
- A relationship to an interface that is not in the list is not an error here: use **@DTDL/Debug** to find it.

#### What next

- **@DTDL/Analysis** shows numbers, hubs and paths, **@DTDL/Debug** looks for mistakes, **@DTDL/Query** answers questions with a language model.
- **Search Models** for your own rules; then **@vis.js/Network** or **Table** to show the result. The example draws the digital twin as a graph.
