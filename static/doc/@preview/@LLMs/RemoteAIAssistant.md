The **@LLMs/Remote AI Assistant** operation connects to external Large Language Model (LLM) servers (like Groq, OpenAI, Ollama, or OpenRouter) to act as an interactive technical Sous-Chef for your ASP recipes.

Leverage powerful remote models to explain ASP logic, brainstorm rules, or document your recipe steps with contextual awareness.

§§§§

#### Remote AI Assistant

The **Remote AI Assistant** provides a sophisticated chat interface that communicates with external LLM APIs. Unlike the Local Assistant, it offloads computation to remote servers, allowing you to use high-performance models regardless of your local hardware capabilities.

##### Station Configuration (Options)

To get your Remote Sous-Chef online, configure the following settings:

* **Model:** Specify the exact model identifier (e.g., `openai/gpt-oss-120b`, the default, for Groq or `gpt-4o` for OpenAI). Click the field to see the models of the server: they are asked with your key, and you can always write another name. If you change the server and the model is not one of its models, a red message says so.
* **Options**, under the chat:
    * **Server type:** Choose from supported providers: **Groq** (default), **OpenAI**, **Ollama**, or **OpenRouter**. It follows the server URL: a server that is none of them, as vLLM, is **OpenAI**. If the type cannot be right, the assistant says so, and corrects it with a click.
    * **Server URL:** The base API URL (default: `https://api.groq.com/openai/v1`).
    * **Endpoint:** The specific API path (default: `chat/completions`).
    * **Temperature:** Controls response randomness (0-100% of the range of the server, default 20). Higher values are more creative.
    * **Longest answer:** The maximum number of tokens in the generated response (default 4096), with those of the reasoning: a low value can cut the answer.
    * **Ingredients to send:** How many previous operations in your recipe should be sent to the AI as context (default 0, that is, all).
    * **Think before answering:** Off by default: the server is asked for as little reasoning as it allows. Turn it on for hard questions, with a higher **Longest answer**.
    * **Send also the data:** Off by default. The recipe above the assistant, its errors, and the names of the predicates of the models at each step (as `link/2`, without their values) are always sent; the input and the models only if you turn this on. If a recipe comes with it on, you are asked once.
    * **Instructions:** The instructions given to the model (a default prompt describing ASP Chef and the protocol below is provided).

###### API Key Management
Remote services require an API key to be registered first.
1. Use the **@LLMs/Register API Key** operation to add your API key for the corresponding server URL: if the key is missing, **Add it above** adds this ingredient for the server of the assistant.
2. API keys are stored in your browser's **Local Storage** or **Session Storage**.
3. **Ollama** on this computer (`localhost`) needs no API key: choose the server type Ollama, and start it with the environment variable `OLLAMA_ORIGINS` set to the address of ASP Chef.
4. Before sending, ASP Chef looks for keys and tokens in the recipe, and asks you if it finds something.
5. Images in the answers are shown as links: loading them could send your data to another server.

#### Features & Technical Support

##### Contextual Awareness
The assistant can "see" the ingredients (operations) higher up in your recipe.
* **Ingredients to send:**
    * If set to **0**, the assistant receives **all** preceding operations as context.
    * If greater than 0, it receives exactly that many previous steps.
* This allows it to:
    * Explain the flow of atoms between operations.
    * Debug specific logic errors in your ASP rules.
    * Suggest improvements based on the current pipeline state.

The assistant also receives the list of the operations, and the documentation of those that share words with your question.

The input of the recipe is not included, unless you turn it on in the options.
If your request mentions the input, the assistant can request a snippet of it (lines `from` to `to`) with a tool call (see below): you are asked before it is sent.

##### Autonomous Documentation (Internal Tools)
The assistant is **instructed** with a specialized **Documentation Protocol**. If it encounters an operation or option it doesn't recognize (i.e., not in its "training" or previous messages), it can autonomously request technical documentation from ASP Chef using a tool call.
A tool call is a reply made only of one of the following commands (the default system prompt instructs the model to use the JSON form):
* `{"system_call":{"type":"doc","operations":["<Op1>","<Op2>"]}}`, or `@@ASP_CHEF_TOOL DOC <Op1>, <Op2>`: the documentation of the given operations;
* `{"system_call":{"type":"input","start":1,"end":80}}`, or `@@ASP_CHEF_TOOL INPUT 1-80`: the lines of the recipe input in the given range;
* `{"system_call":{"type":"operations_list"}}`, or `@@ASP_CHEF_TOOL OPERATIONS LIST`: the list of available operations.

ASP Chef answers with a message starting with `SYSTEM:` (shown in a collapsible box), and the model continues.
* It can make several requests in one reply, and have the documentation of 8 operations at once.
* It will process these requests and incorporate the new knowledge into its final answer.
* It can try a program that it writes, before it suggests it: a reply with a block of code `run`. The program runs in this page, alone (without your input) and for at most 5 seconds; `#script` and `#include` are not accepted.
* It can search the templates of dumbo-asp, read them, and expand a program that applies them (a block `expand`): ask, for example, *Find a dumbo-asp template for reachability, test it, and use its expanded rules in the recipe*. The server of [asp-chef-cli](https://github.com/alviano/asp-chef-cli) must be running, as for the **@dumbo** operations. **Search Models** does not expand templates: the assistant writes the expanded rules, or the ingredients **Encode**, **@dumbo/Expand Templates** and **Search Models** if you want the template itself in the recipe.
* After 8 replies with requests, it is told to answer with what it has. **Stop** ends it at any time.

##### Thought & Reasoning
Models that support internal reasoning (like those providing `reasoning_content` or using `<think>` tags) will have their thought process neatly displayed in a **Thoughts** section, which you can open, keeping the main chat clean. While the model thinks, only its last thought is shown. The thoughts can take half of **Longest answer**: then, or if they go round in circles, the model is asked to answer without them.

#### Changing the Recipe
When the answer is to add, change, replace or remove ingredients, a box shows what would be done: read it, and accept it with its button (**Add to recipe**, **Change #2**, **Remove #3**, or **Apply these changes** for several at once).
* Nothing is done without your click, and `Ctrl+Z` takes all of it back at once.
* For new ingredients you can choose the place, beside the button. If the recipe has an **Interceptor** above the assistant, that is the usual place. For those that are there, only what becomes different is shown: old and new values, and the changed lines of programs.
* The assistant can change only the ingredients that it sees: those above it, not read-only (see *Ingredients to send*).
* If you edited an ingredient after the answer, the change is not possible anymore: ask again.
* Operations and options that do not exist are reported: **Ask to correct it** sends the problem to the model. The same for a long text that the model has seen only in part, as the rest would be lost.
* If the model uses operations that it has not read about, or writes something that cannot be done, ASP Chef gives it their documentation and asks to check the answer before you see it: it takes one more request, and the *First draft* can be opened in the chat.
* If the recipe has an error after the change, or its graph is empty, the box shows it: **Ask to correct it** sends it to the model.
* A warning is shown for JavaScript code and for addresses of other sites: a text in a recipe, or in the input, can mislead a model.

#### Interaction Controls
* **Edit/Delete Messages:** Refine your prompts or prune the conversation history using the icons on them.
* **Steps:** What the model asked ASP Chef for before the answer is in one line above it: click it for the details.
* **Height:** The chat grows with the messages up to its height. Then a handle is under it: drag it to change the height; a double click gives the usual one.
* **Copy to Clipboard:** Quickly extract code snippets or full responses using the copy icon.
* **Stop Generation:** Immediately halt a streaming response if the AI is veering off-track. If the model repeats the same words again and again, it is stopped. You can write the next question while it answers.
* **Clear:** The bin next to **Send** resets the conversation, to start a new culinary experiment.
