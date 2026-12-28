The **@LLMs/MCP AI Assistant** operation lets an assistant outside the browser, as Claude, read and change the recipe by means of the Model Context Protocol (MCP).

Put it at the end of the recipe, start the server (see the details) and press **Connect**.
The assistant sees the input and the ingredients above this one, and can change them; it does not see those below.

- **Server URL** (default `http://localhost:8100`): you are asked to confirm a server that is not on your computer.
- **Automatic reconnection** (default on): if the connection is lost.
- **Ingredients to share** (default 0, that is, all): how many above this one.

The models in input are not changed.

§§§§

#### Start the server

The server is in the [`asp-chef`](https://www.npmjs.com/package/asp-chef) package (from version 2.0), which needs [Node](https://nodejs.org) 22 or later. Your assistant starts it: there is nothing to install or to run.

With Claude Code:

```bash
claude mcp add asp-chef -- npx -y asp-chef mcp
```

With the assistants that have a configuration file, as Claude Desktop:

```json
{
  "mcpServers": {
    "asp-chef": {
      "command": "npx",
      "args": ["-y", "asp-chef", "mcp"]
    }
  }
}
```

Then press **Connect** in the ingredient. The browser may ask if this site can access the apps on your device (or the local network): allow it, as the server is one of them.

The server listens on port 8100 of your computer only, and accepts only the pages of https://asp-chef.alviano.net and of your computer (`--allow-origin` adds another site). `--port` changes the port: change also **Server URL**.
It can also run recipes by itself, without network and JavaScript, to show their output to the assistant.

#### What the assistant can do

- The context is decided when you connect: the ingredients that stay out of it are never touched, also if the assistant removes some of the others. Disconnect to change **Ingredients to share**.
- This ingredient, and those below it, cannot be changed.
- Read-only ingredients of the context can be changed: leave them out with **Ingredients to share** if they must not.
- You are asked before a recipe or an input that seems to contain an API key is sent. If you do not accept, the connection is closed.
- **Activity log** lists the commands, also those that were refused.

#### Connection problems

- After an error the ingredient connects again in 3 seconds, if **Automatic reconnection** is on; after 5 failures in a row it stops.
- *Is the server running?*: the server is off, or the browser does not let this site reach it. Check the settings of the browser for this site.
- Only one of these ingredients is connected at a time, in all the tabs of the browser: when you press **Connect** in one, the others disconnect.

#### Protocol, to write another server

The protocol is open to other servers, as the [ASP Chef MCP Server](https://github.com/pit0500/asp-chef-mcp-server) in Python, the first one.

ASP Chef opens `${Server URL}/events` (server-sent events) and receives there `command` events in JSON. Each has an `action` and its arguments; indexes start from 0, at the first ingredient of the context.

| Action | Arguments | What it does |
| :--- | :--- | :--- |
| `get_recipe` | | Only asks for the current state |
| `set_input` | `input`, `encode` | Replaces the input of the recipe |
| `add_operation` | `operation`, `options`, `at_index` | Adds an ingredient (default: at the end of the context) |
| `edit_operation` | `op_id` or `at_index`, `options` | Changes the options that are given, and keeps the others |
| `fix_operation` | `op_id` or `at_index`, `operation` | Changes the operation of an ingredient |
| `remove_operations` | `at_index`, `how_many` | Removes ingredients (`0`: up to the end of the context) |
| `remove_all_operations` | | Removes all those of the context |
| `swap_operations` | `index_1`, `index_2` | Exchanges two ingredients |
| `duplicate_operation` | `at_index` | Copies an ingredient |
| `toggle_apply_operation`, `toggle_stop_at_operation`, `toggle_show_operation`, `toggle_readonly_operation`, `toggle_hide_header_operation` | `at_index` | Changes a switch of an ingredient |
| `set_global_option` | `option`, `value` | Sets `pause_baking`, `readonly_ingredients`, `show_ingredient_headers`, `show_ingredient_details` or `show_help` |

A command can also have:

- `request_id`: a text, given back with the result;
- `wait_ms`: how long the server waits for the result. ASP Chef answers when the recipe ends, or after this time (at most a minute; 2.5 seconds if missing).

A `replaced` event closes the connection, without connecting again: another page took its place.

When the recipe or the input changes, and after each command, ASP Chef sends a POST to `${Server URL}/sync` with:

- `recipe`: the ingredients of the context, and this one at the end;
- `input`, `encode_input`: the input of the recipe, and whether it is a text to encode in Base64;
- `context_start`: how many ingredients are before the context;
- `connector_index`, `connector_id`: the position of this ingredient in `recipe`, and its id;
- `results`: the commands executed since the last message, as `{"request_id": ..., "refused": ...}`; `refused` says why a command was not executed, and is missing if it was;
- `errors`: texts with the commands that were refused (for example, for an option that does not exist) and the errors of the input and of the ingredients of the context;
- `running`: `true` if the recipe is still running, so that its errors are not known yet;
- `global_options`: the values of the options of `set_global_option`.

After the connection it also sends a POST to `${Server URL}/docs`, with the documentation of all the operations by name in `docs`.
