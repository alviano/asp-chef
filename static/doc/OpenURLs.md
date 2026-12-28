The **Open URLs** operation shows a button for each URL in the models.

The URLs are Base64-encoded in the atoms of **Predicate** (default `__url__`). A click opens the page in a new tab. The input is forwarded unchanged.

To write a URL that depends on the model, use **Encode** with predicate `__url__` and a mustache query, and then **Expand Mustache Queries** on the same predicate: this operation does not expand queries.

[Open an example](/example/OpenURLs)

§§§§

#### Example

The input has some cities:
```asp
city("Turin"). city("Naples"). city("Palermo").
```
An **Encode** adds one URL to each model. So, **Search Models** makes a model for each city:
```asp
% a model for each city
{chosen(X) : city(X)} = 1.
#show chosen/1.
```
The content of **Encode**, with predicate `__url__`, is
```
https://en.wikipedia.org/wiki/{{= X : chosen(X) }}
```
After **Expand Mustache Queries**, with predicate `__url__`, there are three buttons, such as **Open https://en.wikipedia.org/wiki/Turin**.

#### Notes

- Write the whole address, with `https://`: otherwise, it is a page of ASP Chef.
- On the buttons, only the first 50 characters of the URL are shown.
- The buttons of all models are in one list.
- **List GitHub** and **List npm** give encoded URLs in the predicate `__base64__`: write it in **Predicate**.

For links in a text, use **Markdown**: `[{{= X : chosen(X) }}](https://en.wikipedia.org/wiki/{{= X : chosen(X) }})`.
