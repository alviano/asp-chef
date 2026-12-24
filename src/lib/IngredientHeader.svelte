<script>
    import {Badge, Button, ButtonGroup, CardHeader, CardTitle, Icon} from "$lib/ui";
    import {recipe} from "$lib/stores";
    import {ui} from "$lib/state.svelte";
    import Popover from "$lib/Popover.svelte";
    import {Recipe} from "$lib/recipe";

    let {
        id: _id,
        operation,
        index,
        options
    } = $props();

    function mouse_in_draggable_area() {
        ui.drag_disabled = false;
    }

    function mouse_out_of_draggable_area() {
        ui.drag_disabled = true;
    }
</script>

<CardHeader>
    <CardTitle class="h6">
        <Popover title="Ingredient #{index + 1}" class="mw-70">
            {#snippet value()}
                <div>
                    <p><em>(Drag&amp;drop the ingredient index  to move the ingredient in the recipe.)</em></p>
                    {#await Recipe.operation_doc(operation, true)}
                        <em>Loading documentation...</em>
                    {:then doc}
                        {@html doc}
                    {/await}
                </div>
            {/snippet}
            <span aria-hidden="true" onmouseenter={mouse_in_draggable_area} onmouseleave={mouse_out_of_draggable_area} class="drag">
                #{index + 1}.
            </span>
            {operation}{options.name ? ": " + options.name : ""}
            {#if operation.startsWith("@deprecated")}
                <span title="Deprecated operation! Check the documentation for details.">
                    <Icon name="exclamation-triangle" />
                </span>
            {/if}
        </Popover>
        <span class="float-end">
            {#if ui.processing_index === index}
                <Badge color="warning me-2">Processing</Badge>
            {:else if ui.processing_index < index}
                <Badge color="info me-2">Waiting</Badge>
            {/if}
            {#if ui.errors_at_index[index]}
                <Badge color="danger me-2">Errors!</Badge>
            {/if}
            <Popover title="Remove operation" value="Remove ingredient #{index + 1} from the recipe.">
                <Button size="sm" color="danger" onclick={() => Recipe.remove_operation(index)} data-testid="IngredientHeader-remove"><Icon name="trash" /></Button>
            </Popover>
            <ButtonGroup>
                <Popover title="Operations" value="Add Operations ingredient above ingredient #{index + 1}.">
                    <Button size="sm" onclick={() => Recipe.add_operation('Operations', Recipe.common_default_options(), index)} data-testid="IngredientHeader-operations">
                        <Icon name="box-arrow-up" />
                    </Button>
                </Popover>
                <Popover title="Duplicate operation" value="Add a copy of ingredient #{index + 1} below it.">
                    <Button size="sm" onclick={() => Recipe.duplicate_operation(index)} data-testid="IngredientHeader-duplicate"><Icon name="box-arrow-down" /></Button>
                </Popover>
            </ButtonGroup>
            <ButtonGroup>
                <Popover title="Interceptor above" value="Add Interceptor ingredient above ingredient #{index + 1}.">
                    <Button size="sm" onclick={() => Recipe.add_operation('Interceptor', Recipe.common_default_options(), index)} data-testid="IngredientHeader-interceptor-above">
                        <Icon name="box-arrow-in-up" />
                    </Button>
                </Popover>
                <Popover title="Interceptor below" value="Add Interceptor ingredient below ingredient #{index + 1}.">
                    <Button size="sm" onclick={() => Recipe.add_operation('Interceptor', Recipe.common_default_options(), index + 1)} data-testid="IngredientHeader-interceptor-below">
                        <Icon name="box-arrow-in-down" />
                    </Button>
                </Popover>
            </ButtonGroup>
            <ButtonGroup>
                <Popover title="Show ingredient details">
                    {#snippet value()}
                        <div>
                            <p>Activate <Badge color="secondary"><Icon name="binoculars" /></Badge> to show the ingredient details.</p>
                            <p><em>It also invalidates the cache and runs the ingredient.</em></p>
                        </div>
                    {/snippet}
                    <Button size="sm" color="secondary" outline={!options.show} onclick={() => Recipe.toggle_show_operation(index)}>
                        <Icon name="binoculars" />
                    </Button>
                </Popover>
                <Popover title="Show edit controls">
                    {#snippet value()}
                        <div>
                            <p>Activate <Badge color="secondary"><Icon name="pencil" /></Badge> to modify the ingredient.</p>
                            <p><em>It also invalidates the cache and runs the ingredient.</em></p>
                        </div>
                    {/snippet}
                    <Button size="sm" color="secondary" outline={options.readonly} onclick={() => Recipe.toggle_readonly_operation(index)}>
                        <Icon name="pencil" />
                    </Button>
                </Popover>
                <Popover title="Show ingredient header bar">
                    {#snippet value()}
                        <div>
                            <p>Click on <Badge color="secondary"><Icon name="arrow-down-up" /></Badge> to hide the header bar.</p>
                            <p>Header bars can be shown back by clicking on the number of hidden headers in the button <Badge color="secondary"><Icon name="arrow-down-up" /></Badge>.</p>
                        </div>
                    {/snippet}
                    <Button size="sm"
                            color="secondary"
                            onclick={() => Recipe.toggle_hide_header_operation(index)}>
                        <Icon name="arrow-down-up" />
                    </Button>
                </Popover>
                <Popover title="Skip ingredient">
                    {#snippet value()}
                        <div>
                            <p>Activate <Badge color="warning"><Icon name="skip-forward" /></Badge> to skip the ingredient.</p>
                        </div>
                    {/snippet}
                    <Button size="sm" color={options.apply ? "secondary" : "warning"} outline={options.apply} onclick={() => Recipe.toggle_apply_operation(index)} data-testid="IngredientHeader-skip">
                        <Icon name="skip-forward" />
                    </Button>
                </Popover>
                <Popover title="Terminate recipe here">
                    {#snippet value()}
                        <div>
                            <p>The recipe is terminated after applying an ingredient with the <strong>pause button</strong> <Badge color="danger"><Icon name="pause-fill" /></Badge> active.</p>
                        </div>
                    {/snippet}
                    <Button size="sm" color={options.stop ? "danger" : "secondary"} outline={!options.stop} onclick={() => Recipe.toggle_stop_at_operation(index)} data-testid="IngredientHeader-stop"><Icon name="pause-fill" /></Button>
                </Popover>
            </ButtonGroup>
            <ButtonGroup>
                <Popover title="Move operation up" value="Move ingredient #{index + 1} up in the recipe.">
                    <Button size="sm" disabled={index <= 0} onclick={() => Recipe.swap_operations(index - 1, index)} data-testid="IngredientHeader-move-up"><Icon name="arrow-up" /></Button>
                </Popover>
                <Popover title="Move operation down" value="Move ingredient #{index + 1} down in the recipe.">
                    <Button size="sm" disabled={index + 1 >= $recipe.length} onclick={() => Recipe.swap_operations(index, index + 1)} data-testid="IngredientHeader-move-down"><Icon name="arrow-down" /></Button>
                </Popover>
            </ButtonGroup>
        </span>
    </CardTitle>
</CardHeader>

<style>
    span.drag {
        cursor: grab;
    }
</style>