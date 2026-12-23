The **@LLMs/Register API Key** operation gives the possibility to register API keys to access servers providing LLMs services.

You can include this ingredient in a recipe to ease the registration of the API key for a specific server, or put it in an ad-hoc recipe to configure the browser of your users.

The API key is not saved in the recipe, but in the session storage.
It is accessible only in the current tab of the browser.

The API key can also be saved in the local storage of the browser to be retrieved in the future.
In this case, if a recipe in a different session tries to access the API key, the user will be asked to enable the key before using it.

API keys can be removed using the **@LLMs/Unregister API Keys**.

§§§§

Security is a primary concern when dealing with LLM API keys. This operation provides a safe way to handle them within the ASP-chef environment.

#### Registration Options

1.  **Enable for this session only**: The key is kept in the browser's `sessionStorage` and is cleared as soon as you close the tab.
2.  **Enable and register permanently (in Local Storage)**: The key is enabled for the session and also stored in `localStorage`. This allows you to reload the recipe and continue working without re-entering the key. **Attention!** The key is stored as plain JSON (it is not encrypted), so anyone with access to your browser profile can read it.

#### How it works

When a **@LLMs/Chat Completion** operation needs to make a call, it looks for the key of the specific **Server URL** being used (one key per server URL; registering a new key for the same URL replaces the previous one). The key enabled in the session storage is used first; otherwise, if a key is in the local storage, the user is asked to enable it for the session; otherwise, an error is reported.

#### Usage Tip

The API key itself is **never** included in the ASP models or the recipe share link. This ensures that you can share your recipes with others without accidentally exposing your private credentials.

