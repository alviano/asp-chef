<script>
    import {Card, CardBody} from "$lib/ui";
    import OperationsList from "$lib/operations/+OperationsList.svelte";
    import {Recipe} from "$lib/recipe";
    import {consts} from "$lib/consts";
</script>

<Card>
    <CardBody class="p-0" data-testid="OperationsPanel-list">
        <OperationsList index={undefined} />
        {#if consts.DEBUG}
            <code class="p-3">({Recipe.number_of_operations})</code>
        {/if}
    </CardBody>
</Card>
