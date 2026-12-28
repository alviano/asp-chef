The **@preview/@LLMs/Remote AI Assistant** operation is a chat about your recipe with a language model on a server, as Groq, OpenAI, OpenRouter or Ollama.

Ask it to explain the recipe, to find a mistake, or to do something new: it suggests changes to the ingredients above this one, and you accept them with a click.

The server needs an API key: **Add it above** adds the ingredient to register it.
The recipe above the assistant, its errors and the names of the predicates are sent with each question.
The input and the models are not, unless you turn on **Send also the data** or accept a request of the assistant.

The models in input are not changed.

§§§§

#### Start

1. Register the key of the server with **@LLMs/Register API Key**. The default server is Groq.
2. Click the field of the model to choose one, or write its name (default `openai/gpt-oss-120b`). If the server does not have it, a red message says so.
3. Write the question. For example: *Explain this recipe*, *Show the result as a graph*, *Why is there no model?*

**Ollama** on this computer needs no key: in the options write its address, `http://localhost:11434/v1`, and start it with the environment variable `OLLAMA_ORIGINS` set to the address of ASP Chef.

#### Options

- **Server URL** (default `https://api.groq.com/openai/v1`).
- **Server type** (default Groq): Groq, OpenAI, Ollama or OpenRouter. It follows the address: a server that is none of them, as vLLM, is **OpenAI**. If the type cannot be right, the assistant says so, and a button corrects it.
- **Endpoint** (default `chat/completions`): added to the address.
- **Temperature** (default 20, from 0 to 100): rescaled to the range of the server. Higher values give more varied answers.
- **Longest answer** (default 4096 tokens): with the thoughts, so a low value can cut the answer.
- **Ingredients to send** (default 0, that is, all): how many above this one.
- **Think before answering** (default off): otherwise the server is asked for as little reasoning as it allows. Turn it on for hard questions, with a higher **Longest answer**.
- **Send also the data** (default off): the input, and the first 3 models that arrive here.
- **Instructions**: how the model must behave. What ASP Chef can do, and how to suggest changes, are added to them.

#### What is sent

- Always: the chat, the ingredients in YAML, their errors, and the names of the predicates at each step (as `link/2`, without values). Also the list of the operations, and the documentation of up to 8 of them: those that share words with your question, and those of the recipe.
- With **Send also the data**: the input and the models. If a recipe comes with this option on, you are asked first.
- If the model asks for some lines of the input, you are asked before they are sent.
- If there seems to be a key or a token in what is sent, you are asked first.

Images in the answers are shown as links: loading them could send your data to another server.
If the server says that the request is too long, it is sent again with less of the recipe, and a note under the answer says so.

#### Changes to the recipe

A box shows what would be done: read it, and accept it with its button (**Add to recipe**, **Change #2**, **Remove #3**, or **Apply these changes** for several at once). Nothing is done without your click, and `Ctrl+Z` takes all of it back at once.

- You can choose the place of new ingredients, beside the button. If there is an **Interceptor** above the assistant, the usual place is just above it.
- For the ingredients that are there, only the options that become different are shown, with the old and the new value, or the changed lines of a program.
- The assistant can change only the ingredients that it sees and that are not read-only.
- If you edit an ingredient after the answer, its change is not possible anymore: ask again.
- What cannot be done is reported, for example an option that does not exist, or a new version of a text that the model has seen only in part. The same for an error of the recipe after the change. **Ask to correct it** sends the problem to the model.
- A warning is shown for JavaScript code and for the addresses of other sites: a text in a recipe, or in the input, can mislead a model.

#### What the model can ask to ASP Chef

Before the answer, the model can make requests. They are in one line above the answer: click it for the details. After 8 replies with requests it is told to answer.

- The documentation of operations, up to 8 at once.
- Lines of the input, if you accept.
- The result of a program that it wrote, to try it before it suggests it. The program runs in this page, alone, without your input and for at most 5 seconds; `#script` and `#include` are not accepted.
- Templates of dumbo-asp: search them, read them, and expand a program that applies them. They are offered to the model only if the chat or the recipe names dumbo or templates. Ask, for example, *Find a dumbo-asp template for reachability, test it, and use its expanded rules in the recipe*. The server of [asp-chef-cli](https://github.com/alviano/asp-chef-cli) must be running, as for the **@dumbo** operations.

ASP Chef also checks the suggestions before you see them. If the model used operations that it has not read about, or wrote something wrong, it receives their documentation and answers again: it is one more request, and the *First draft* can be opened in the chat.

The requests use the tools of the chat API. If the server refuses them, or the endpoint is `/api/chat` of Ollama, the model writes them as text, and ASP Chef answers with a message that starts with `SYSTEM:`:

```json
{"system_call":{"type":"doc","operations":["Search Models","Graph"]}}
{"system_call":{"type":"input","start":1,"end":80}}
```

Programs are then in blocks of code named `run` and `expand`. You need this only if you write your own **Instructions**.

#### The chat

- **Stop** ends the answer. A model that repeats itself is stopped; if it was thinking, it is asked to answer without thoughts. The thoughts can take half of **Longest answer**.
- The icons on a message copy it, edit it or delete it. **Save**, after an edit, removes all the messages below it.
- **Thoughts** opens the reasoning of the model.
- The bin beside **Send** clears the chat. The chat is not saved in the recipe.
- When the chat is full, drag the handle under it to change its height; a double click gives the usual one.

#### Which assistant

- **@preview/@LLMs/Local AI Assistant** needs no key and sends nothing, but its models are small.
- **@LLMs/MCP AI Assistant** connects an assistant that you already have, as Claude.
- **@LLMs/Chat Completion** is not a chat: it asks a question as a step of the recipe, and the answer goes to the next ingredient.
