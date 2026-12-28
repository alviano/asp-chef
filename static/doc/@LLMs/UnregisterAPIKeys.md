The **@LLMs/Unregister API Keys** operation removes from your browser the API keys saved with **@LLMs/Register API Key**.

It lists the servers whose key is in the local storage, that is, saved for the next visits:

- **Unregister** removes the key of one server, **Unregister all (from Local Storage)** those of all.
- **Disable ... API keys in this session** removes the keys that are enabled in this tab.

The two are separate: a key that you unregister can still be used in this tab until you disable it, or close the tab.

§§§§

#### To remove a key completely

1. Press **Disable ... API keys in this session**.
2. Press **Unregister** beside its server.

Do both before you leave a computer that is not yours. If you only disable the keys, those in the local storage stay there: you are asked to enable them when a recipe needs them.

The keys are of the browser, not of the recipe: what you remove here is removed for all the recipes. The models in input are not changed.

To replace a key you do not need this operation: register the new one for the same server.
The keys are still valid for the server: if one was stolen, revoke it on the site of the server.
