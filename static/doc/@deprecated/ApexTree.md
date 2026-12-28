**Deprecated**: use **TreeSpider**, or **@vis.js/Network**. Here this operation does nothing: it forwards the input.

The **@deprecated/ApexTree** operation shows trees made with [ApexTree](https://apexcharts.com/apextree/demos/), but **only in local installations** of ASP Chef where you add that library, because of its licence. The details say how.

Each atom `__tree__("...")` is a tree: a configuration in (relaxed) JSON, Base64-encoded, which can have Mustache queries on the atoms of the model.

§§§§

---

__How to use this operation in a local installation__

Check that the [licence of ApexTree](https://apexcharts.com/pricing/) is compatible with your usage.

Run `npm add apextree`.

Replace the content of `src/lib/operations/@deprecated/ApexTree.logic.ts` with the following code:
```javascript
import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@deprecated/ApexTree";
export const default_extra_options = {
    predicate: Option("__tree__", "Predicate containing the tree configuration (Base64 JSON)", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in tree configuration", "boolean"),
    echo: Option(false, "Include tree configuration in output", "boolean"),
    show_model_index: Option(false, "Show model index above tree", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));
}
```

Replace the content of `src/lib/operations/@deprecated/ApexTree.svelte` with the following code:
```javascript
<script module>
    // the logic of the operation is in ApexTree.logic.ts
    import * as logic from "./ApexTree.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import ApexTree from "./+ApexTree.svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let models = $state.raw([]);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            models = input;
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.predicate} oninput={edit} data-testid="ApexTree-predicate" />
        <Button outline={!options.multistage} onclick={() => { options.multistage = !options.multistage; edit(); }}>Multi-Stage</Button>
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <Button outline={!options.show_model_index} onclick={() => { options.show_model_index = !options.show_model_index; edit(); }}>Model Index</Button>
    </InputGroup>
    {#snippet output()}
        <div >
            <div class="m-1" style="overflow-y: auto;">
                {#each models as model, model_index (model_index)}
                    {#if options.show_model_index}
                        <h6 class="text-center">Model #{model_index + 1}</h6>
                    {/if}
                    {#key model}
                        {#each model.filter(atom => atom.predicate === options.predicate) as configuration, item_index (item_index)}
                            <ApexTree part={model} index={index} configuration_atom={configuration} multistage={options.multistage} />
                        {/each}
                    {/key}
                {/each}
            </div>
        </div>
    {/snippet}
</Operation>
```

Add the file `src/lib/operations/@deprecated/+ApexTree.svelte` with the following content:
```javascript
<script>
    import ApexTree from "apextree";
    import {onMount} from "svelte";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_configuration} from "$lib/view_template";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    let chart = $state.raw();

    onMount(async () => {
        try {
            const configuration = await expand_configuration('ApexTree', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            new ApexTree(chart, configuration.options || {}).render(configuration.data || {});
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="chart" bind:this={chart}>
</div>

<style>
    div.chart {
        margin: 5px;
    }
</style>
```

You are ready to go!

---

An easy way to go is to start with an example from the ApexTree website.
For example, let's consider the *Dynamic view change* example:
https://apexcharts.com/apextree/demos/dynamic-view-change/

We have to adapt the `data` and `options` objects, and include them in a single object.
Here it is:
```javascript
{
  data: {
    id: 'Species',
    name: 'Species',
    children: [
      {
        id: '2',
        name: 'Plants',
        children: [
          {
            id: '3',
            name: 'Mosses',
          },
          {
            id: '4',
            name: 'Ferns',
          },
        ],
      },
      {
        id: '8',
        name: 'Fungi',
      },
      {
        id: '9',
        name: 'Lichens',
      },
      {
        id: '10',
        name: 'Animals',
        children: [
          {
            id: '11',
            name: 'Invertebrates',
            children: [
              {
                id: '12',
                name: 'Insects',
              },
            ],
          },
          {
            id: '16',
            name: 'Vertebrates',
            children: [
              {
                id: '17',
                name: 'Fish',
              },
              {
                id: '19',
                name: 'Reptiles',
              },
            ],
          },
        ],
      },
    ],
  },
  options: {
    contentKey: 'name',
    width: 800,
    height: 700,
    nodeWidth: 150,
    nodeHeight: 50,
    childrenSpacing: 150,
    siblingSpacing: 30,
    direction: 'top',
    fontSize: '20px',
    fontFamily: 'sans-serif',
    fontWeight: '600',
    fontColor: '#a06dcc',
    borderWidth: 2,
    borderColor: '#a06dcc',
    canvasStyle: 'border: 1px solid black;background: #f6f6f6;',
  }
}
```
The tree is a JavaScript object, reflecting the recursive structure of the tree.
If we provide the above content in an **Encode** ingredient with predicate `__tree__`, and after that we add an **@deprecated/ApexTree** ingredient, we obtain the tree.

However, it can be more interesting to take data from the input model.
The main difficulty is to adapt the relational format of ASP facts to the recursive representation used by **ApexTree**.
We can take advantage of the `tree` predicate of Mustache queries.
Let's say we have the following input:
```asp
                    node(root, "Species").
  tree(root, 2).    node(2, "Plants").
    tree(2, 3).     node(3, "Mosses").
    tree(2, 4).     node(4, "Ferns").
  tree(root, 8).    node(8, "Fungi").
  tree(root, 9).    node(9, "Lichens").
  tree(root, 10).   node(10, "Animals").
    tree(10, 11).   node(11, "Invertebrates").
      tree(11, 12). node(12, "Insects").
    tree(10, 16).   node(16, "Vertebrates").
      tree(16, 17). node(17, "Fish").
      tree(16, 19). node(19, "Reptiles").
```

Modify the **Encode** ingredient as follows:
```javascript
{
  data: {{
    #show tree(my_tree, root(Node)) : tree(Node,_), not tree(_,Node).
    #show tree(my_tree, node(Node, @string_format("{id: '%s', name: '%s', children: [{CHILDREN}] }", Node, Name))) : node(Node,Name).
    #show tree(my_tree, link(A,B)) : tree(A,B).
  }},
  options: {
    contentKey: 'name',
    width: 800,
    height: 700,
    nodeWidth: 150,
    nodeHeight: 50,
    childrenSpacing: 150,
    siblingSpacing: 30,
    direction: 'top',
    fontSize: '20px',
    fontFamily: 'sans-serif',
    fontWeight: '600',
    fontColor: '#a06dcc',
    borderWidth: 2,
    borderColor: '#a06dcc',
    canvasStyle: 'border: 1px solid black;background: #f6f6f6;',
  }
}
```

Note that we are using the `tree` predicate in the Mustache query to take data from the input model and shape them as a tree.
