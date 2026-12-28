<script lang="ts">
    // The model in use is not one of its server: often the server was changed, and the model was not.
    import {Button} from "$lib/ui";
    import {host_of} from "$lib/operations/@preview/@LLMs/remote_llm";

    interface Props {
        model: string;
        server: string;
        models: string[];       // those of the server
        onchoose: (model: string) => void;
        ongo: () => void;       // to the list
    }

    let {model, server, models, onchoose, ongo}: Props = $props();
</script>

<div class="alert alert-danger assistant-alert" role="alert" data-testid="UnlistedModel">
    <span>{#if model.trim()}<strong>{model}</strong> is not a model of {host_of(server)}.{:else}Choose a model of {host_of(server)}.{/if}</span>
    {#if models.length === 1}
        <Button size="sm" onclick={() => onchoose(models[0])}>Use {models[0]}</Button>
    {:else}
        <Button size="sm" onclick={ongo}>Choose the model</Button>
    {/if}
</div>
