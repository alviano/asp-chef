<script lang="ts">
    // A row of the list of options (Options.svelte), for a long text
    interface Props {
        value: string;
        disabled?: boolean;
        onedit: () => void;
    }

    let {value = $bindable(), disabled = false, onedit}: Props = $props();
    const uid = $props.id();
</script>

<div class="option-row option-row-wide">
    <label for={uid}>Instructions</label>
    <div class="option-control">
        <textarea id={uid} class="textarea w-100" rows={8} bind:value oninput={onedit} {disabled}></textarea>
    </div>
</div>
