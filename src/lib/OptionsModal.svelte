<script>
    import {
        Button,
        FormGroup,
        Input,
        InputGroup,
        InputGroupText,
        Label,
        Modal,
        ModalBody,
        ModalFooter,
        ModalHeader
    } from "$lib/ui";
    import {columns} from "$lib/phone.svelte";
    import {settings} from "$lib/state.svelte";
    import {consts} from "$lib/consts";
    import {supports_64_bits} from "$lib/core/clingo6";

    /**
     * @typedef {Object} Props
     * @property {boolean} [open]
     */

    /** @type {Props} */
    let { open = $bindable(false) } = $props();

    function toggle() {
        open = !open;
    }
</script>

<Modal isOpen={open} {toggle}>
    <ModalHeader {toggle}>Options</ModalHeader>
    <ModalBody>
        <FormGroup>
            <Label>Operations panel ({Math.round(columns.operations_width)}%)</Label>
            <Input
                    type="range"
                    name="operations"
                    min={consts.OPERATIONS_PANEL_MIN_VALUE}
                    max={consts.OPERATIONS_PANEL_MAX_VALUE}
                    bind:value={columns.operations_width}
                    step={1}
            />
        </FormGroup>
        <FormGroup>
            <Label>I/O panel ({Math.round(columns.io_width)}%)</Label>
            <Input
                    type="range"
                    name="io"
                    min={consts.IO_PANEL_MIN_VALUE}
                    max={consts.IO_PANEL_MAX_VALUE}
                    bind:value={columns.io_width}
                    step={1}
            />
        </FormGroup>
        <FormGroup>
            <Label>Input height ({settings.input_height}%)</Label>
            <Input
                    type="range"
                    name="height"
                    min={consts.INPUT_HEIGHT_MIN_VALUE}
                    max={consts.INPUT_HEIGHT_MAX_VALUE}
                    bind:value={settings.input_height}
                    step={1}
            />
        </FormGroup>
        <FormGroup>
            <Label>Baking delay ({settings.baking_delay}ms; quick recipes wait less)</Label>
            <Input
                    type="range"
                    name="delay"
                    min={consts.BAKING_DELAY_MIN_VALUE}
                    max={consts.BAKING_DELAY_MAX_VALUE}
                    bind:value={settings.baking_delay}
                    step={50}
            />
        </FormGroup>
        <FormGroup>
            <Input type="switch" name="remote-clingo" label="Remote clingo" bind:checked={settings.clingo_remote_on} />
            <p class="option-note">Native clingo, served by the server below, instead of the one of this page.</p>
        </FormGroup>
        <FormGroup>
            <Label>Server</Label>
            <Input
                    name="server"
                    bind:value={settings.server_url}
            />
        </FormGroup>
        {#if supports_64_bits()}
            <FormGroup>
                <Input type="switch" name="clingo-64" label="More memory for clingo" bind:checked={settings.clingo_64} />
                <p class="option-note">Up to 16 GB, if your computer has it, instead of 4 GB. Clingo is a bit slower.</p>
            </FormGroup>
        {/if}
        <FormGroup>
            <Label>GitHub API Token (set it only on trusted browsers)</Label>
            <Input
                    type="password"
                    name="github-token"
                    bind:value={settings.github_api_token}
            />
        </FormGroup>
        <FormGroup>
            <Label>GitHub short links configuration</Label>
            <InputGroup>
                <Input
                        name="github-username"
                        bind:value={settings.github_username}
                        placeholder="username"
                />
                <Input
                        name="github-repository"
                        bind:value={settings.github_repository}
                        placeholder="repository"
                />
            </InputGroup>
            <InputGroup>
                <InputGroupText>/</InputGroupText>
                <Input
                        name="github-path"
                        bind:value={settings.github_path}
                        placeholder="path"
                />
            </InputGroup>
        </FormGroup>
    </ModalBody>
    <ModalFooter>
        <Button color="primary" onclick={toggle}>Close</Button>
    </ModalFooter>
</Modal>

<style>
    .option-note {
        margin: 0.125rem 0 0;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }
</style>
