The **@DTDL/Debug** operation looks for mistakes in a digital twin, as references to interfaces that do not exist, or names that are used twice.

Put it after **@DTDL/Parse**, whose facts it reads from `__base64__`. It shows *VALID*, or *FAILED* with the list of the mistakes and a suggestion for each.
An interface that no other one refers to is only a warning, but it is counted too: a digital twin with a single interface is always *FAILED*.

The list needs no key. The button with the robot asks a language model how to correct a mistake, and needs a key of OpenRouter.

The list is only shown, and `__base64__` is removed from the output; the other atoms stay.

[Open an example](/example/@DTDL/Debug)

§§§§

#### What is checked

- **References**: the target of a relationship, the parent in `extends`, the interface of a component, and the types of properties and commands must exist in the document.
- **Names**: the elements of an interface must have different names, also if one is a property and the other a telemetry, a relationship or a command. A property or a telemetry must not have the name of an inherited one.
- **Inheritance**: no cycles in `extends`, and at most 3 levels.
- **Self references**: a relationship or a component must not refer to its own interface.
- **Types**: an `Enum` must have values, and an `Object` must have fields.
- **Interfaces that are not referenced** by a relationship, by `extends` or by a component (warning).

What is not valid in DTDL v4, as a missing `@id`, is found before, by **@DTDL/Parse**. The number of instances (`maxMultiplicity`) is not checked, as it is not in the definition.

#### The example

The digital twin of a greenhouse has a relationship with a pump that is not defined, and a fan with a property and a telemetry both named `speed`. The report starts with

> **ERROR: Relationship '("dtmi:greenhouse:Greenhouse;1","hasPump")' references undefined interface 'dtmi:greenhouse:Pump;1'**
> Check DTDL model or add missing interface definition

> **ERROR: Interface 'dtmi:greenhouse:Fan;1' has ambiguous name 'speed' used by both a property and a telemetry**
> DTDL contents names must be unique across all element types

and has two warnings, for `Greenhouse;1` and `SmartFan;1`, which no other interface refers to.

#### Suggestions of a language model

Register the key with **@LLMs/Register API Key**, for the server `https://openrouter.ai/api/v1`. The model is `qwen/qwen2.5-coder-7b-instruct`, with temperature 0.
To use another server or model, put **@LLMs/Config** before this ingredient, with its usual predicate `__llms_config__`.
Only the mistake is sent, not the whole digital twin. The suggestion is a text to read: the definition is not changed.

When the ingredient is shown without a key, some messages say that it is missing: you can ignore them if you do not want suggestions.

#### Notes

- **Error Json**, **Error Yaml**, **Suggestion Json** and **Suggestion Yaml** download the mistakes and the suggestions.
- The options are `predicate` (default `__base64__`), the predicate of the facts, and `prefix`, which is not used.
- If no facts arrive, for example because **Prefix** is not empty in **@DTDL/Parse**, the result is *VALID*: check that the digital twin arrives here.
