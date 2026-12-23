The **@DTDL/Query** operation lets you ask questions about a parsed DTDL model in natural language.

The input is expected to contain DTDL facts produced by **@DTDL/Parse** (Base64-encoded in `__base64__` by default; option `predicate`).
The operation uses an LLM configuration provided through `__llms_config__` (e.g., by **@LLMs/Config**) and translates the request into ASP rules, executes them, and produces both raw facts and a short natural-language answer.

The workflow is:

- write a natural-language query;
- generate an ASP query from the request;
- run the query on the parsed DTDL facts;
- summarize the result in plain language.

The output includes:

- the generated ASP query;
- the resulting ASP facts;
- a concise natural-language answer.

Results can be downloaded in JSON or YAML format.
An OpenRouter-compatible API key is required: register it with **@LLMs/Register API Key** (for server `https://openrouter.ai/api/v1`, unless another server is configured).

The atoms of `__base64__` are removed from the output, unless option `echo` is true (default false); the other atoms are forwarded unchanged.
The configuration of the LLM is read from the atoms of the predicate given by option `predicate_config` (default `__llms_config__`), as produced by **@LLMs/Config**.

§§§§

Use **Encode** to store a DTDL definition, then **@DTDL/Parse** to convert it to ASP facts, and finally **@DTDL/Query** to explore the model.

Example queries:

- `Find interfaces with writable properties`
- `Show all telemetries with their schemas`
- `Which interfaces can communicate with VineyardPlot?`
