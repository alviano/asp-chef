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
    import {settings} from "$lib/state.svelte";
    import {consts} from "$lib/consts";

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
            <Label>Operations panel ({settings.operations_panel_width}%)</Label>
            <Input
                    type="range"
                    name="operations"
                    min={consts.OPERATIONS_PANEL_MIN_VALUE}
                    max={consts.OPERATIONS_PANEL_MAX_VALUE}
                    bind:value={settings.operations_panel_width}
                    step={1}
            />
        </FormGroup>
        <FormGroup>
            <Label>I/O panel ({settings.io_panel_width}%)</Label>
            <Input
                    type="range"
                    name="io"
                    min={consts.IO_PANEL_MIN_VALUE}
                    max={consts.IO_PANEL_MAX_VALUE}
                    bind:value={settings.io_panel_width}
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
            <Label>Server</Label>
            <Input
                    name="server"
                    bind:value={settings.server_url}
            />
        </FormGroup>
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