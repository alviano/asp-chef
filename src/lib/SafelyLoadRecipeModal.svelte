<script>
    import {resolve} from "$app/paths";
    import {Button, FormGroup, Input, Label, Modal, ModalBody, ModalFooter, ModalHeader} from "$lib/ui";
    import {Utils} from "$lib/utils";
    import {Recipe} from "$lib/recipe";

    /**
     * @typedef {Object} Props
     * @property {boolean} [open]
     */

    /** @type {Props} */
    let { open = $bindable(false) } = $props();

    let value = $state('');

    function toggle() {
        open = !open;
    }

    async function rewrite_url(url) {
        let recipe_url;
        try {
            recipe_url = await Recipe.expand_if_short_link(url);
        } catch (error) {
            Utils.snackbar(error, {color: 'error'});
            return undefined;       // stay here, with the message
        }
        try {
            const hash = new URL(recipe_url).hash;
            return `${resolve('/safe-open')}${hash}`;
        } catch {
            Utils.snackbar("Invalid URL", {color: 'warning'});
        }
    }

    async function load() {
        const url = await rewrite_url(value);
        if (url) {
            location.href = url;
        }
    }

    async function open_in_new_tab() {
        const url = await rewrite_url(value);
        if (url) {
            window.open(url);
            toggle();
        }
    }
</script>

<Modal isOpen={open} {toggle}>
    <ModalHeader {toggle}>Options</ModalHeader>
    <ModalBody>
        <FormGroup>
            <Label>Recipe URL</Label>
            <Input
                    type="text"
                    name="url"
                    bind:value
                    placeholder="URL recipe..."
            />
        </FormGroup>
    </ModalBody>
    <ModalFooter>
        <Button color="secondary" onclick={toggle}>Close</Button>
        <Button color="primary" onclick={load}>Load (here)</Button>
        <Button color="primary" onclick={open_in_new_tab}>Open (in new tab)</Button>
    </ModalFooter>
</Modal>