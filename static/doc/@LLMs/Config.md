The **@LLMs/Config** operation adds to the models in input atoms defining the configuration for LLMs services.

Each configuration parameter is saved in a predicate (default `__llms_config__`) as a key-value pair.
Values are double-quoted strings.

Configuration parameters with no value are not produced in output.
Server type is produced in output only if the server parameter has a value.

Currently supported server types:
- Groq (the default, with server `https://api.groq.com/openai/v1`)
- Ollama
- OpenAI
- OpenRouter

The temperature sets the level of "creativity" (i.e., randomness) of the model.
High-temperature implies more randomness.
It is a number between 0 and 100 (default 20), rescaled to the range of the server (0–2 for Groq and OpenRouter, 0–1 for OpenAI and Ollama).

§§§§

This operation centralizes the setup for all subsequent LLM calls in your recipe. It transforms the UI selections into facts that the **@LLMs/Chat Completion** ingredient can consume.

#### Key Configuration Options

- **Server**: The base URL of the LLM provider (e.g., `https://api.openai.com/v1`).
- **Endpoint**: The specific API path (default: `/chat/completions`).
- **Model**: The specific model identifier (default: `openai/gpt-oss-120b`; e.g., `gpt-4o`, `llama-3.1-8b-instant`); click the field to see the models of the server: they are asked with the key registered for it, and you can always write another name.
- **Temperature**: A value between 0 and 100 (default: 20) that controls deterministic (0) versus creative (100) output. It is rescaled to the range accepted by the server type (e.g., 20 is sent as 0.4 to Groq, and as 0.2 to OpenAI).

#### Resulting Facts

The generated facts look like this:
```asp
__llms_config__(server, "https://api.groq.com/openai/v1").
__llms_config__(server_type, "Groq").
__llms_config__(endpoint, "/chat/completions").
__llms_config__(model, "openai/gpt-oss-120b").
__llms_config__(temperature, "20").
```

#### Why use this ingredient?

While you could manually write these facts in an **Encode** ingredient, **@LLMs/Config** provides:
1.  **UI Helpers**: Easy dropdowns and sliders for common settings.
2.  **Validation**: Ensures that settings are correctly formatted for the internal LLM driver.
3.  **Dynamic Swapping**: You can easily swap providers or models for the entire recipe by changing just one ingredient.

