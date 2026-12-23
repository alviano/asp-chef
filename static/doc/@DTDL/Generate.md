The **@DTDL/Generate** operation creates DTDL models from higher-level specifications.

It supports three modes:

- **LLM**: generate DTDL from a short textual description;
- **Template**: generate a basic interface from a predefined template;
- **Schema**: convert a JSON Schema or OpenAPI-like object definition into DTDL.

In LLM mode, the operation extracts entities from the description, applies ASP-based checks, generates DTDL JSON, validates it, and reports the result.
Template and Schema modes produce DTDL directly without requiring an existing parsed model.

The output includes:

- the generated DTDL JSON;
- validation feedback;
- quality or constraint notes when available.

Generated content can be downloaded as JSON, or sent to the pipeline with **Send to Pipeline**: the DTDL is saved in the recipe (option `dtdl`, empty by default) and added to every model in output, Base64-encoded in predicate `__base64__` (option `predicate`), so that it can be processed by **@DTDL/Parse**.
If no DTDL was sent, the input is forwarded unchanged.

LLM mode requires an OpenRouter-compatible API key registered with **@LLMs/Register API Key** (for server `https://openrouter.ai/api/v1`, unless another server is configured).
Server, model and temperature can be set by an **@LLMs/Config** ingredient placed before this operation (predicate `__llms_config__`).
The configuration of the LLM is read from the atoms of the predicate given by option `predicate_config` (default `__llms_config__`), as produced by **@LLMs/Config**. The option `echo` is currently not used.

§§§§

Use **@DTDL/Generate** when you want to bootstrap a new digital twin model.

Example prompts:

- `Create a temperature and humidity sensor with a calibration command`
- `Build a smart valve actuator with open and close commands`
