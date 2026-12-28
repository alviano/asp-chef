<script lang="ts" module>
    /** All the ingredients of the link, or one ingredient Recipe with it. */
    export type PasteChoice = 'ingredients' | 'recipe';

    export interface PastedLink {
        how_many: number;
        /** The names of their operations. */
        operations: string;
        has_input: boolean;
        /** Undefined: nothing is added. */
        onchoice: (choice: PasteChoice | undefined) => void;
    }
</script>

<script lang="ts">
    // Before the ingredients of a link are added to the recipe, if they were not copied in this browser (see SelectionKeys.svelte).
    import {Button, Modal, ModalBody, ModalFooter, ModalHeader} from "$lib/ui";
    import {tick} from "svelte";

    let {how_many, operations, has_input, onchoice}: PastedLink = $props();

    const one = $derived(how_many === 1);
    const cancel = () => onchoice(undefined);
    // after the dialog is moved to its place in the page (it would lose the focus)
    const focus = (node: HTMLElement) => { void tick().then(() => node.querySelector('button')?.focus()); };
</script>

<Modal isOpen={true} toggle={cancel}>
    <ModalHeader toggle={cancel}>Add {one ? 'an ingredient' : `${how_many} ingredients`} from a link?</ModalHeader>
    <ModalBody>
        <p>{one ? 'It was' : 'They were'} not copied in this browser, and will work on the data of this recipe: go on only if you trust who made the link.</p>
        <p>Operations: {operations}.{has_input ? ' The input of the link is not added.' : ''}</p>
        <p class="mb-0">One Recipe keeps {one ? 'it' : 'them'} together, with the link: you can ungroup it later.</p>
    </ModalBody>
    <ModalFooter>
        <span {@attach focus}><Button onclick={cancel}>Cancel</Button></span>
        <Button outline onclick={() => onchoice('recipe')}>Add as one Recipe</Button>
        <Button color="primary" onclick={() => onchoice('ingredients')}>Add the {one ? 'ingredient' : 'ingredients'}</Button>
    </ModalFooter>
</Modal>
