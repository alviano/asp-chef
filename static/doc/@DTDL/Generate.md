The **@DTDL/Generate** operation helps you to write a digital twin in DTDL, from a description, a template or a JSON Schema.

- **LLM Generation**: a language model writes it from a description in your words. It needs a key of OpenRouter, or of the server in **@LLMs/Config**.
- **Template**: fill in the elements of a sensor, an actuator or a controller.
- **JSON Schema**: paste the schema of an object.

The last two need no key.
The result is only shown until you press **Send to Pipeline**: then it is saved in the recipe, and added to each model in output, Base64-encoded in `__base64__`, ready for **@DTDL/Parse**.

[Open an example](/example/@DTDL/Generate)

§§§§

#### LLM Generation

Register the key with **@LLMs/Register API Key** for the server `https://openrouter.ai/api/v1`. The model is `qwen/qwen2.5-coder-7b-instruct`; put **@LLMs/Config** before this ingredient to use another server, model or temperature.

Write what the digital twin is made of, for example:

- `Create a temperature and humidity sensor with a calibration command`
- `Build a smart valve actuator with open and close commands`

The model first finds the interfaces in the description. Then ASP rules check them: every sensor needs a telemetry, and every relationship must target one of the interfaces. With the outcome, the model writes the DTDL.
**Raw LLM Output** is there if something went wrong: often a larger model solves it.

#### Template

Press **Sensor**, **Actuator** or **Controller**, also if **Sensor** is already selected: it fills in the usual elements, for example a telemetry `value` for a sensor. Write the **Interface Name**, change the telemetries, the properties and the commands, and press **Generate from Template**.
The `@id` is `dtmi:NAMESPACE:NAME;1`. Relationships are not in the templates: add them by hand in the JSON.

#### JSON Schema

The schema of one object, with `title` (or `$id`) and `properties`. A whole OpenAPI document is not read: paste one of its schemas, with a `title`.

- A field with `readOnly: true` is a telemetry, the others are properties.
- A property is writable if it is not in `required`.
- `number` is `double`; `string` is `date`, `time`, `dateTime` or `duration` if its `format` says so. Arrays are kept.
- Objects inside the object become `string`: write them by hand.

#### The result

The DTDL is checked as in **@DTDL/Parse**. **Quality Score** is the percentage of the interfaces that have both a display name and a description.
**Download JSON** saves it in a file. To change it by hand, copy it in **Encode**, and use that instead of this ingredient.

#### Options

- `dtdl` (default empty): what was sent with **Send to Pipeline**. If it is empty, the input is not changed.
- `predicate` (default `__base64__`): the predicate of the DTDL in the output.
- `predicate_config` (default `__llms_config__`): the predicate of **@LLMs/Config**.
- `mode` and `echo` are not used.

They have no field in the ingredient.

#### The example

It has the DTDL of a weather station, already sent. After **@DTDL/Parse**, the rules of **Search Models** give

```asp
sends("temperature","double").
sends("humidity","double").
can_set("interval","integer").
can_do("calibrate").
```
