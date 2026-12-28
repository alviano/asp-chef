The **@preview/@ComfyUI/Image Generation** operation runs a workflow of ComfyUI and adds the generated images to the model.

The workflow is the JSON that ComfyUI exports in **API format**, Base64-encoded in `__comfy__` (option **Configuration**): paste it in **Encode**.
It can have mustache queries, for example to write the prompt with the atoms of the model.

Only the images of the nodes `SaveImageWebsocket` are taken. Each one is Base64-encoded in `__comfy_image__` (option **Output**), and **Markdown** can show it.

ComfyUI must be running: the default address is `http://localhost:8188`.
If something goes wrong there is a warning, and the recipe goes on without images.

§§§§

#### The configuration

The JSON is the workflow, or an object with the workflow and other keys:

- `workflow`: the workflow in API format;
- `server` (default `http://localhost:8188`): the address of ComfyUI;
- `timeout_ms` (default 120000): how long to wait for the images, in milliseconds;
- `client_id` (default: a new one for each run).

For example, with a model that has `subject("a red bicycle")`, this is a part of the content of **Encode**, with the predicate `__comfy__`:

```json
{
  "server": "http://localhost:8188",
  "timeout_ms": 300000,
  "workflow": {
    "6": {
      "class_type": "CLIPTextEncode",
      "inputs": { "text": "a photo of {{= X : subject(X) }}", "clip": ["4", 1] }
    },
    "9": {
      "class_type": "SaveImageWebsocket",
      "inputs": { "images": ["8", 0] }
    }
  }
}
```

The other nodes of the workflow are as ComfyUI exports them. If the workflow ends with `SaveImage`, replace it with `SaveImageWebsocket`, or no image arrives.

#### Options

- **Configuration** (default `__comfy__`): the predicate of the configuration. Each of its atoms is a workflow to run.
- **Multi-Stage** (default off): expand also the queries that are in the result, until nothing changes.
- **Echo** (default off): keep the configuration in the output. The other atoms are always kept.
- **Output** (default `__comfy_image__`): the predicate of the images.

#### Show the images

In a **Markdown** ingredient:

```markdown
{{= png(X) : __comfy_image__(X) }}
```

#### When there are no images

- *WebSocket error*: ComfyUI is off, its address is wrong, or it refuses this site. Start it with `--enable-cors-header`.
- *POST /prompt failed (400)*: the workflow is not valid, often because it was not exported in API format.
- *Timeout while waiting for ComfyUI*: raise `timeout_ms`.
- No warning: the workflow has no node `SaveImageWebsocket`.
