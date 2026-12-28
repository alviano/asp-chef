The **Server** operation sends each model to a server of yours, by HTTP, and replaces it with the models of the reply.

Write the address in **URL**. The server receives a JSON object with the atoms of the model (`input_part`), the decoded content of the `__base64__` atoms (`decoded_input`) and the text in **Options** (`options`), and replies with `{"models": [["a", "b(1)"], ["c"]]}`: a list of models, each one a list of atoms, without dots.

The result is remembered while the input does not change: add **Invalidate Cache** above to ask again at each run.

§§§§

Use it for what the browser cannot do: programs in other languages, databases, solvers with more memory. For JSON or text that is already on the web, and for programs in JavaScript, use **Javascript**.

#### The request

A POST request for each model, with a JSON body:
```json
{
  "input_part": ["edge(1,2)", "edge(2,3)"],
  "decoded_input": ["reach(X) :- edge(1,X)."],
  "options": "models=0"
}
```
- `input_part`: the atoms of the model, without the encoded ones, unless **Echo** is on (default off).
- `decoded_input`: the decoded content of the atoms of the predicate in **Decode** (default `__base64__`).
- `options`: the text in **Options**. Only your server knows what it means.

#### The reply

- `{"models": [...]}`: these models replace the input model. An empty list removes it. The input atoms are not added: the server must send them back, if they are needed.
- `{"error": "..."}`: the text is shown as the error of the ingredient, and the recipe stops.

#### A small server

This server in Python adds to each model the number of its atoms: `a. b.` gives `a. b. size(2).` Run it, then write `http://localhost:9000` in **URL**.
```python
import json
from http.server import BaseHTTPRequestHandler, HTTPServer

class Handler(BaseHTTPRequestHandler):
    def reply(self, content=b""):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(content)

    def do_OPTIONS(self):       # the browser asks this before the first request
        self.reply()

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        atoms = request["input_part"]
        reply = {"models": [atoms + [f"size({len(atoms)})"]]}
        self.reply(json.dumps(reply).encode())

HTTPServer(("localhost", 9000), Handler).serve_forever()
```
The headers `Access-Control-Allow-...` (CORS) are needed: without them, the browser does not give the reply to ASP Chef. Instead of `*`, write the address of ASP Chef to refuse other sites.

#### Errors

- `Cannot reach the server`: it is not running, the address is wrong, the CORS headers are missing, or the browser did not allow it. The first time, the browser can ask for the permission to access a server on your computer (`localhost`): allow it. You can change it later in the settings of the site, next to its address.
- `did not reply with JSON (status 500)`: the server failed. Look at its messages.
- `The reply of the server has no models`: the reply is JSON, but without the property `models`.

A recipe from someone else can have the address of their server: look at **URL** before you use it with private data. For servers that are not on your computer, use HTTPS.
