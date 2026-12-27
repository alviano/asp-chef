The **@LLMs/Local AI Assistant** runs a local Large Language Model directly in your browser to act as your interactive Sous-Chef.

Chat, edit prompts, and tune model parameters on the fly without needing an external API.

§§§§

The **AI Assistant** is a powerful, interactive chat interface that runs Large Language Models (LLMs) entirely within your browser using WebGPU via the `@mlc-ai/web-llm` engine. It acts as your personal digital Sous-Chef, ready to help you brainstorm, code, or process text locally—meaning fast, private inferences with no data sent to external servers.

#### Kitchen Tuning (Configuration Options)

Before you start cooking up prompts, you can tune your Sous-Chef's behavior:

* **Model Selection:** Use the searchable text box to find and select official Web-LLM models, or type in your own compatible model ID (default: `Qwen3.5-2B-q4f16_1-MLC`). Models with `f16` in their name need a GPU with 16-bit numbers: if yours has not, the assistant proposes the version with `f32`.
* **Load Chef / Reload:** Click **Load Chef** to initialize the engine. If the GPU is lost (e.g., it ran out of memory), the assistant says it, and you can load the model again without losing the chat. **Reset** stops the service worker and loads the page again, if everything is stuck.

Under the chat, **Options** opens the list of the others:

* **Temperature:** Controls creativity (default 0.3). Lower values (e.g., 0.2) are focused and deterministic; higher values (e.g., 0.8+) are more creative.
* **Top P:** An alternative to temperature that controls the vocabulary pool (default 0.95).
* **Repetition penalty:** Above 1 (default 1.05), it helps prevent the model from repeating the same words or phrases.
* **Longest answer:** The maximum length of the answer, in tokens (default 1024).
* **Memory:** In tokens (default 8192), for the recipe, the chat and the answer together. A larger one needs more memory on the GPU; load the model again to use it. Models made for less than 4096 tokens keep their size.
* **Ingredients to read:** How many ingredients above this one are given to the model, in YAML (default 0, that is, all).
* **Think before answering:** For Qwen 3 and 3.5 (default off): the answer takes longer, and may be cut if the thoughts use all of **Longest answer**.
* **Instructions:** Tell the AI how to act. The list of the operations, and how to read their documentation, are added to it.

Drag the handle under the chat to change its height; a double click gives the usual one.

#### 👨‍🍳 Features & Interaction

* **Smart Thought Parsing:** Many modern small models generate a reasoning process before answering. If the model outputs reasoning within `<think>` tags, the interface neatly tucks it away in a **Thoughts** section, which you can open, so your main response stays clean. While the model thinks, only its last thought is shown.

* **Add to recipe:** When the answer is to add ingredients, a box shows them: read them, choose their place, and click **Add to recipe** (`Ctrl+Z` takes all of it back). To have the ingredients that are there changed or removed, use the Remote AI Assistant with a larger model: small ones often change the wrong one. What cannot be done is reported, for example an option that does not exist: **Ask to correct it** tells the model. Only models of about 4B or more are asked to write these boxes: smaller ones invent too many options. Nothing is done without your click.

* **Edit History (Update & Reheat):** Made a typo, or want to branch the conversation? Click the pencil (**Edit**) of a message. Saving the edit will automatically trim the conversation history back to that point, letting you type a new prompt or regenerate from a clean slate.
* **Interruptible Generation:** If the AI is going off-script, hit the **Stop** button to immediately halt the stream. If the model repeats the same words again and again, it is stopped. You can write the next question while it answers.
* **Message Management:** Use the icons on a message to copy its Markdown or to delete it from the chat.
* **Clear:** The bin next to **Send** resets the conversation.
* **What the model knows:** The name and a short description of each operation (not of those with a prefix, as `@dumbo/`), the documentation of those that share words with your question, the input, the ingredients above the assistant, the first models that arrive to it, and the errors of the recipe. If they do not fit in the context, long texts are shortened, and the assistant says so under the answer.
* **Documentation and Input on Demand:** The model can request the documentation of operations, or some lines of the recipe input, by replying only with `@@ASP_CHEF_TOOL DOC <Op1>, <Op2>`, `@@ASP_CHEF_TOOL INPUT from-to` (e.g., `1-80`), or `@@ASP_CHEF_TOOL OPERATIONS LIST`. ASP Chef answers with a `SYSTEM:` message and the model continues; after 3 requests, it is told to answer with what it has.

#### 📝 Usage Notes

1. **First Time Loading:** The initial load of a new model may take a few moments as it downloads the model weights to your browser's cache. You will see a progress bar indicating the status. Subsequent loads will be nearly instant.
2. **Check the answers:** Models that run in a browser are small, and make mistakes, also in the names of options.
3. **Hardware Limits:** Because this runs locally, performance and maximum model size depend strictly on your machine's available RAM and GPU capabilities.
