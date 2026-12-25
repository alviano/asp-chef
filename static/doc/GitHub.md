The **GitHub** operation takes a URL pointing to a public file on GitHub and fetches its content (possibly via jsDelivr).

**Important!** The URL must be in the format `https://github.com/user/repo/blob/version/filepath`. Use **Set HTTP Cache Policy** to configure the cache policy. Note that the GitHub API has a rate limit, while jsDelivr may take some time to update.

If GitHub refuses the request and there is a **GitHub API Token** in the **Options** dialog of ASP Chef, you are asked whether the recipe can use it to read that repository: accept only if you trust the recipe, as it can send the files elsewhere.

The content is Base64 encoded and wrapped by the specified predicate (defaulting to `__base64__`).

The name of the unary predicate can be specified in the recipe. If the wildcard `*` is used as URL, URLs are actually taken (Base64-encoded) from the `__base64__` atoms.

The encoded content can be consumed by operations such as **Markdown** and **Search Models**.

§§§§

This operation allows you to pull external data or code directly from GitHub repositories into your ASP-chef pipeline.

#### Dynamic URLs with Wildcards

By setting the **URL** option to `*`, you can dynamically fetch files based on the input facts. When using the wildcard, the operation looks for atoms of the same name as the **Predicate** option (default: `__base64__`), whose argument is the Base64-encoded URL (URLs of jsDelivr pointing to GitHub files are also accepted).

Example input (the encoding of `https://github.com/example/repo/blob/main/data.json`):
```asp
__base64__("aHR0cHM6Ly9naXRodWIuY29tL2V4YW1wbGUvcmVwby9ibG9iL21haW4vZGF0YS5qc29u").
```

The operation will replace that atom with:
```asp
__base64__("...base64 content of data.json...").
```

If a URL (the one in the **URL** option, or one taken from the input with the wildcard) does not point to GitHub, an error is reported and the input is forwarded unchanged.
If the **URL** option is empty, the input is forwarded unchanged.

#### Rate Limiting and Caching

GitHub's API enforces rate limits on unauthenticated requests. To avoid hitting them, ASP-chef often uses `cdn.jsdelivr.net` for faster and more reliable access.

Files are also remembered for 5 minutes, so that changing the input of the recipe does not download them again.
If you have just changed a file on GitHub, use the button to reload the recipe (keybinding `R`), or add a **Set HTTP Cache Policy** operation with value `reload` earlier in your recipe.

#### Usage Example: Remote Rules

1.  **GitHub**: URL points to an `.asp` file on your repository.
2.  **Search Models**: Use the fetched rules as the program to execute.

This setup allows you to maintain your logic program on GitHub and always have the latest version running in your ASP-chef recipe.

