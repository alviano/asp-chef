The **@LLMs/Config** operation adds the address of a server for large language models, and the model to use, to each model in input.

The atoms have the form `__llms_config__(KEY, "VALUE")`. They are read by **@LLMs/Chat Completion**, **@DTDL/Query**, **@DTDL/Generate** and **@DTDL/Debug**, so put this ingredient before them.
Fields without a value give no atom.

If you change **Server**, the **Type** follows its address.
Click **Model** to see the models of the server.
**Temperature** goes from 0 (always the most likely words) to 100 (more random); the default is 20.

The API key is not here: register it with **@LLMs/Register API Key**.

§§§§

#### Options

- **Server** (default `https://api.groq.com/openai/v1`): the base address.
- **Type** (default Groq): Groq, Ollama, OpenAI or OpenRouter. Other servers compatible with OpenAI, as vLLM, have the type OpenAI.
- **Endpoint** (default `/chat/completions`): the path added to the address. For Ollama it is `/api/chat`, with the server `http://localhost:11434`.
- **Model** (default `openai/gpt-oss-120b`): the list is asked with the key registered for the server, and you can always write another name. If the server does not have the model, a red message says so.
- **Temperature** (default 20): rescaled to the range of the server, that is, 0-2 for Groq and OpenRouter, and 0-1 for OpenAI and Ollama. For example, 20 is sent as 0.4 to Groq, and as 0.2 to OpenAI.
- **Predicate** (default `__llms_config__`): change it if the recipe uses more servers, and give the same name to the ingredient that reads it (**Configuration** in **@LLMs/Chat Completion**).

#### Output

With the default options, each model has also these atoms:

```asp
__llms_config__(server,"https://api.groq.com/openai/v1").
__llms_config__(server_type,"Groq").
__llms_config__(endpoint,"/chat/completions").
__llms_config__(model,"openai/gpt-oss-120b").
__llms_config__(temperature,"20").
```

The values are strings, also the temperature.
You can write these facts yourself, for example in the input of the recipe or in the rules of **Search Models**, to ask the same question to more models: one model for each configuration.
Do not add two configurations with the same predicate to one model: the last value of each key is used.
