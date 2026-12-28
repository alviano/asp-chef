The **@LLMs/Register API Key** operation saves the API key of a server for large language models in your browser.

Write the address in **Server** and the key in **Api Key**, then press one of the buttons:

- **Enable for this session only**: the key is in this tab of the browser, until you close it.
- **Enable and register permanently (in Local Storage)**: the key is also kept for the next visits, and you are asked before it is used in another session.

The key is never in the recipe, in its link or in the models.
The address must be the same, letter by letter, as in the ingredient that uses the key.
Keys are removed with **@LLMs/Unregister API Keys**.

§§§§

#### Which ingredients use the key

**@LLMs/Chat Completion**, **@preview/@LLMs/Remote AI Assistant**, **@DTDL/Query**, **@DTDL/Generate** and **@DTDL/Debug** look for the key of their server:

1. the key enabled in this session is used;
2. otherwise, if there is one in the local storage, you are asked to enable it for this session;
3. otherwise, there is an error: *No API key found for this server*.

There is one key for each address: a new key for the same address replaces the old one.
`https://api.groq.com/openai/v1` and `https://api.groq.com/openai/v1/` are two different addresses.

#### Security

A key in the local storage is not encrypted: who can use your browser profile can read it. On a computer that is not yours, use **Enable for this session only**.

#### In recipes for others

**Server** (default `https://api.groq.com/openai/v1`) is saved in the recipe, the key is not. So you can put this ingredient at the start of a recipe that you share: the others find the right address, and write their own key.
The models in input are not changed.
