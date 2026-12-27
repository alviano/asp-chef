The **MCP AI Assistant** operation acts as a bridge between ASP Chef and external tools (like LLMs) via the Model Context Protocol (MCP).

When active, it establishes a persistent connection using Server-Sent Events (SSE) to listen for commands and continuously synchronizes the recipe state with a remote server.

The following options are available:

- **Server URL**: the base URL of the MCP-compatible server (default: `http://localhost:8100`). A server that is not on your computer is used only after a confirmation, because it can read and change the recipe and its input.
- **Automatic reconnection**: if enabled, the operation automatically attempts to restore the connection if it is lost.
- **Context Ingredients**: limits the number of preceding operations sent to the server as context. Set to `0` to include the entire preceding recipe.

The input models are passed through unchanged.

§§§§

This operation turns ASP Chef into a remotely-controllable interface, enabling powerful workflows where recipe construction and modification are driven by external services or autonomous agents.

#### Typical Pipeline

The **MCP AI Assistant** should typically be placed at the end of the logic chain you want an agent to manage:

```
[Static Logic] → [Fixed Data] → [MCP AI Assistant (Context=0)]
```

In this setup, an LLM connecting via MCP can see and modify all ingredients preceding the ingredient, but cannot see or modify anything that follows it.

#### Command Execution (Tool Reference)

The operation exposes a comprehensive set of tools to the remote server. When a client issues a command, it is dispatched to the following handlers:

| Action | Description |
| :--- | :--- |
| `get_recipe` | Forces an immediate synchronization of the current state. |
| `set_input` | Updates the raw text input entering the pipeline. |
| `add_operation` | Inserts a new ingredient at a specific index. |
| `edit_operation` | Updates the options/rules of an existing ingredient. |
| `remove_operations` | Deletes `how_many` ingredients from an index (`0`: all those up to the end of the exposed context). |
| `remove_all_operations` | Deletes all ingredients within the exposed context. |
| `swap_operations` | Reorders two ingredients. |
| `duplicate_operation` | Clones an existing ingredient at its current position. |
| `fix_operation` | Changes the type/name of an existing operation. |
| `set_global_option` | Sets UI states: `pause_baking`, `readonly_ingredients`, `show_ingredient_headers`, `show_ingredient_details`, `show_help`. |
| `toggle_apply_operation`, `toggle_stop_at_operation`, `toggle_show_operation`, `toggle_readonly_operation`, `toggle_hide_header_operation` | Boolean toggles of an ingredient (apply, stop, show, readonly, hide header). |

#### Synchronization Protocol

Whenever the recipe or input changes, the operation POSTs the current state to `${Server URL}/sync`. The payload includes:

- **recipe**: A JSON array of the ingredients within the context.
- **input**: The current raw text entering the first ingredient in context.
- **connector_index**: The 0-based index of the MCP AI Assistant within the synchronized slice.
- **encode_input**: Whether the input is a text to be encoded in Base64.
- **context_start**: How many ingredients are before the context (they are not in `recipe`).
- **results**: The commands executed since the last message, as `{"request_id": ..., "refused": ...}`: `refused` is why a command was not executed, and is missing if it was.
- **running**: `true` if the recipe is still running, so that its errors are not known yet.
- **errors**: What went wrong, as texts: the commands that were not executed (e.g., an operation or an option that does not exist), and the errors of the ingredients within the context. After a command it is sent when the recipe has run, so that the server can give it to the model as the result.
- **global_options**: Current UI state (Baking status, visibility settings).

Commands arrive as `command` events of `${Server URL}/events`, in JSON. Besides `action` and its arguments, a command can have a `request_id` (a text, given back in `results`) and `wait_ms`, how long the server waits for the result: the message with the result is sent when the recipe ends, or after this time (at most a minute; 2.5 seconds if missing). A `replaced` event closes the connection, without connecting again: another page took its place.

This allows the remote server to maintain a "Mirror" of the ASP Chef state, which is essential for providing LLMs with accurate context.

#### Placement and Protection

The position of the **MCP AI Assistant** ingredient is critical for security and stability:

- **Context Boundary**: The remote server only "sees" the portion of the recipe defined by the **Context Ingredients** setting (counting backwards from the **MCP AI Assistant**'s position when it connects: the ingredients before them stay out also if the server removes some).
- **Keys**: You are asked before a recipe or an input that seems to contain an API key is sent.
- **Self-Protection**: To maintain a stable connection, the remote server is strictly prohibited from modifying or removing the **MCP AI Assistant** ingredient itself or any operations following it. A `remove_all_operations` command will only clear the recipe *within the exposed context*.

#### Exclusive Connection Management

To prevent synchronization conflicts and ensure a single "source of truth", this ingredient implements an exclusive connection policy:

- **Single Active Instance**: Only one **MCP AI Assistant** connection can be active at any given time.
- **Auto-Disconnection**: If you click **Connect** on a specific MCP AI Assistant ingredient, any other active connection—whether it belongs to another MCP AI Assistant ingredient in the same recipe or an instance running in a different browser tab/window—will be automatically disconnected.
- **Identifier-based Logic**: This behavior is enforced using the ingredient's unique identifier. Each time a connection is initiated, a broadcast signal is sent to all other instances, which will gracefully shut down their connection if they detect a new active session.

#### Quick Start: Local Implementation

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

Then press **Connect** in the ingredient. The browser may ask if this site can access the apps on your device (or the local network): allow it, as the server is one of them. The server listens on port 8100 of your computer only, and accepts only the pages of ASP Chef; `--port` changes the port (then change also **Server URL**). It can also run recipes by itself, without network and JavaScript, to show their output to the assistant.

The protocol above is open to other servers, as the [ASP Chef MCP Server](https://github.com/pit0500/asp-chef-mcp-server) in Python, the first one.
