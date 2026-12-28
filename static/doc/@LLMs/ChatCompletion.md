The **@LLMs/Chat Completion** operation sends messages to a large language model and adds its answer to the model.
There is one call for each model in input.

The server and the language model are read from the atoms of **@LLMs/Config**, and the key is the one given to **@LLMs/Register API Key**.
Write a message with **Encode**, in the predicate `__user__` (or `__system__`, `__assistant__`), or as a fact `__message__(user("What is 2 + 2?"))`.
Messages can have mustache queries on the atoms of the model.

The answer is Base64-encoded in `__base64__/1` (option **Output**).
The messages are removed from the output, unless you turn on the options **Keep...**; the other atoms, also those of the configuration, stay.

§§§§

#### A recipe

1. **@LLMs/Register API Key**, once for each browser and server.
2. **@LLMs/Config** with the server and the model.
3. **Encode** with the predicate `__user__` and the text of the question.
4. **@LLMs/Chat Completion**.
5. **Markdown** to show the answer, or **Search Models** if the answer is made of facts (it decodes `__base64__`).

#### Messages

There are two ways to write them:

- A predicate for each role, with one Base64-encoded argument. Use it for long texts, with **Encode**.
  ```asp
  __user__("V2hhdCBpcyAyICsgMiA/"). % What is 2 + 2 ?
  ```
- The predicate `__message__`, with the role (`system`, `user` or `assistant`) and a text that is not encoded:
  ```asp
  __message__(user("What is 2 + 2 ?")).
  ```

They are sent in the order of the atoms in the model. An ingredient that solves or sorts, as **Search Models**, can change this order: add the messages after it.

#### Data in the messages

Mustache queries are expanded on the model, as in **Markdown**. With the facts

```asp
person(john). age(25).
```

the message

```asp
__message__(user("The person {{= (X,) : person(X) }} is {{= (A,) : age(A) }} years old. Write a greeting.")).
```

is sent as `The person john is 25 years old. Write a greeting.`
A term alone must be in a tuple, `(X,)`: with `{{= X : person(X) }}` there is a warning, and the name is missing.

#### Options

- **Configuration** (default `__llms_config__`): the predicate of **@LLMs/Config**.
- **Messages** (default `__message__`), **System role** (`__system__`), **User role** (`__user__`), **Assistant role** (`__assistant__`): the predicates of the messages.
- **Keep messages**, **Keep text for system**, **Keep text of user**, **Keep text of assistant** (off by default): leave them in the output.
- **Output** (default `__base64__`): the predicate of the answer.

#### Servers

| Type | Server | Endpoint | Key |
| :--- | :--- | :--- | :--- |
| [Groq](https://console.groq.com/docs/api-reference#chat-create) | `https://api.groq.com/openai/v1` | `/chat/completions` | https://console.groq.com/keys |
| [OpenAI](https://platform.openai.com/docs/api-reference/chat) | `https://api.openai.com/v1` | `/chat/completions` | https://platform.openai.com/api-keys |
| [OpenRouter](https://openrouter.ai/docs/api-reference/chat-completion) | `https://openrouter.ai/api/v1` | `/chat/completions` | https://openrouter.ai/keys |
| [Ollama](https://github.com/ollama/ollama/blob/main/docs/api.md#generate-a-chat-completion) | `http://localhost:11434` | `/api/chat` | any text |

Other servers compatible with OpenAI, as vLLM, have the type OpenAI.
Start Ollama with the environment variable `OLLAMA_ORIGINS='https://asp-chef.alviano.net'` (or the address of your copy of ASP Chef).
It needs no key, but this operation wants one: register any text for its address.

#### When it does not work

- **No answer and no error**: the configuration has no server or no model, or its predicate is not the one in **Configuration**.
- **No API key found for this server**: the key is registered for each address, which must be written in the same way in **@LLMs/Config** and in **@LLMs/Register API Key**.
- **Many models in input**: there is a call for each. Use **Select Model** or **Merge** before this ingredient if you want only one.

To chat about the recipe, use an assistant instead: **@preview/@LLMs/Remote AI Assistant** or **@preview/@LLMs/Local AI Assistant**.
