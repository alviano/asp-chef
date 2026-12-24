The **Server** operation asks a remote or local server to process the input.

Each model in input is sent to the server, which must reply with an array of models. Additional options can be sent to the server; it is up to the server to interpret such options. For example, a server may implement the _Search Models_ operation and accept options like a predicate to decode, the number of models to compute and so on.

Note that the result is cached (as for many other operations). In order to fetch new data even if the input didn't change, add an _Invalidate Cache_ operation.

§§§§

This operation allows you to delegate the processing of your ASP models to an external service. This is useful when the required computation is too heavy for the browser, requires specialized hardware, or involves proprietary algorithms.

#### Communication Protocol

The operation sends an HTTP POST request to the specified **URL** for each model in input.
- **Body**: A JSON object with the following properties:
  - `input_part`: the atoms of the model (an array of strings);
  - `decoded_input`: the decoded content of the atoms of the decode predicate (default `__base64__`), an array of strings; these atoms are not included in `input_part`, unless **Echo** is enabled;
  - `options`: the options configured in the ingredient (a string).
- **Response**: The server is expected to return a JSON object with a property `models`, an array of models, each model being an array of atoms (strings). The models replace the input model.

- **Errors**: The server can reply with a property `error` (a string) instead of `models`: it is shown on the ingredient.

#### A Server on Your Computer

The first time, the browser asks for the permission to access a server on your computer (`localhost`): allow it, otherwise the server cannot be reached. The permission can be changed later in the settings of the site, next to its address.

#### Use Cases: Offloading Computation

*   **Remote Solving**: Send your program and facts to a high-performance cluster running a specialized version of Clingo or another solver.
*   **Machine Learning Integration**: Pass your models to a Python server that applies a neural network model to the facts and returns new "inferred" facts.
*   **Database Lookups**: Use the server as a proxy to query a SQL or NoSQL database based on the current context of your ASP models.

#### Security Note

When using a remote server, ensure that the connection is secure (HTTPS) if your models contain sensitive information. The server must also support Cross-Origin Resource Sharing (CORS) to allow requests from the ASP-chef domain.

