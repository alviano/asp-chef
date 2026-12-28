The **@preview/@LLMs/Local AI Assistant** operation is a chat about your recipe with a language model that runs in your browser.
No key is needed, and nothing leaves your computer.

Choose a model and press **Load Chef**: the first time it is downloaded. The browser must support WebGPU.
Then ask how to do something, or what is wrong: the model reads the input, the ingredients above this one, the models that arrive here and the errors.

Models of 4B or more can also suggest ingredients: **Add to recipe** adds them.
Small models make mistakes, also in the names of the options: check the answers, or use **@preview/@LLMs/Remote AI Assistant**.

The models in input are not changed.

§§§§

#### Load a model

- **The model** (default `Qwen3.5-2B-q4f16_1-MLC`): click the field to search among the models of [WebLLM](https://github.com/mlc-ai/web-llm). Those with `f16` in their name need a GPU with 16-bit numbers: if yours has not, the assistant proposes the version with `f32`.
- **Load Chef** downloads the model, or takes it from the cache of the browser, and starts it; then the button is **Reload**. If the GPU is lost, for example because its memory is full, the assistant says so: load the model again, the chat is still there.
- The button with the arrows (**Reset**) stops the service worker and loads the page again, if everything is stuck.

The model is one for all the tabs, and answers one question at a time. Speed, and how large a model can be, depend on your GPU.

#### Options

- **Temperature** (default 0.3, from 0 to 2): 0 for always the most likely words; higher values give more varied answers.
- **Top P** (default 0.95): only the most likely words, up to this probability.
- **Repetition penalty** (default 1.05): above 1, the model repeats itself less.
- **Longest answer** (default 1024 tokens): with the thoughts.
- **Memory** (default 8192 tokens): for the recipe, the chat and the answer together. More memory needs more of the GPU; load the model again to use it. Models made for less than 4096 tokens keep their size.
- **Ingredients to read** (default 0, that is, all): how many above this one.
- **Think before answering** (default off): for Qwen 3 and 3.5. The answer takes longer, and is cut if the thoughts use all of **Longest answer**.
- **Instructions**: how the model must behave. The list of the operations, and how to read their documentation, are added to them.

#### What the model knows

- The name and a sentence for each operation, but not for those with a prefix, as `@dumbo/`.
- The documentation of up to 3 operations: those that share words with your question, and those of the recipe.
- The input, the ingredients in YAML, the first 3 models that arrive here, and the errors.

If all this does not fit in **Memory**, long texts and the first messages are left out, and a note under the answer says so.
The model can also ask ASP Chef for the documentation of other operations; after 3 requests it is told to answer. These steps are in one line above the answer: click it for the details.

#### Add to the recipe

When the answer is to add ingredients, a box shows them. Read them, choose their place and click **Add to recipe**; `Ctrl+Z` takes all of it back. Nothing is done without your click.
If something cannot be done, for example an option does not exist, **Ask to correct it** tells the model.

To have the ingredients that are there changed or removed, use **@preview/@LLMs/Remote AI Assistant** with a larger model: small ones often change the wrong one.

#### The chat

- **Stop** ends the answer. A model that repeats the same words again and again is stopped.
- The icons on a message copy it, edit it or delete it. **Save**, after an edit, removes all the messages below it.
- **Thoughts** opens the reasoning of the model.
- The bin beside **Send** clears the chat. The chat is not saved in the recipe.
- When the chat is full, drag the handle under it to change its height; a double click gives the usual one.
