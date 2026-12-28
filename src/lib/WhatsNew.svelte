<script lang="ts">
    // For who knows ASP Chef from before version 2: what is new, and where the things they used are now.
    import {Button, Modal, ModalBody, ModalFooter, ModalHeader} from "$lib/ui";
    import {V1_ADDRESS} from "$lib/core/versions";
    import {COPY, PASTE, SHORTCUT, UNDO} from "$lib/shortcut";
    import {settings, ui} from "$lib/state.svelte";

    const all_versions = import.meta.env.VITE_ALL_VERSIONS === 'true';

    function close() {
        ui.whats_new = false;
        settings.news = '2';
    }

    const MOVED = [
        ['The buttons above the recipe', 'The menu ··· at the top right. Their keys are the same.'],
        ['The buttons of an ingredient', 'Its menu ···. Help, skip and stop appear when the pointer is on the ingredient.'],
        ['The options of an ingredient', 'Under “Options”: those you changed are named beside it. Some names are new: Echo is “Keep encoded content”.'],
        ['The height of an ingredient', 'Drag the short line at its bottom.'],
        ['Input and Output', 'Still at the side. Their menu ··· moves them into the recipe, or hides them.'],
    ];
</script>

<Modal isOpen={ui.whats_new} toggle={close} class="max-w-2xl!">
    <ModalHeader toggle={close}>What's new in version 2</ModalHeader>
    <ModalBody>
        <ul class="news">
            <li><strong>Add an ingredient where you want.</strong> Move the pointer between two ingredients and press +, or press {SHORTCUT} and type its name.</li>
            <li><strong>See the models at each step.</strong> Click the number of models between two ingredients.</li>
            <li><strong>Work on many ingredients at once.</strong> Click on the title of one, then hold Shift and click on another. A bar groups them into one Recipe, skips or copies them, and you can drag them together.</li>
            <li><strong>Share a page.</strong> Share gives a link to the recipe, or to a page with only what readers need.</li>
            <li><strong>Dark colors, and phones.</strong> The colors are those of your system, or choose them in the menu ···.</li>
            <li><strong>Clingo 6, with decimals.</strong> Programs can have <code>1.5</code>. A few results change: <code>-7/2</code> is now -4, it was -3.</li>
        </ul>
        <details>
            <summary>Where did it go?</summary>
            <dl class="moved" data-testid="WhatsNew-moved">
                {#each MOVED as [before, now] (before)}
                    <dt>{before}</dt>
                    <dd>{now}</dd>
                {/each}
            </dl>
        </details>
        <details>
            <summary>More news, and what changes in clingo</summary>
            <ul class="news">
                <li><strong>Operations in groups.</strong> Open the group you need, or type its name; A–Z above the list gives the list you know.</li>
                <li><strong>Store and Restore are connected.</strong> Restore has a list of the stored models: no IDs to copy.</li>
                <li><strong>Copy and paste ingredients.</strong> {COPY} and {PASTE} work on the selected ones, also between two recipes. You can also paste a link to a recipe: its ingredients are added to yours.</li>
                <li><strong>Recipes in a recipe.</strong> Ungroup, in the menu ··· of a Recipe, puts its ingredients in its place. Explode still adds them below it, and now skips the Recipe: it was applied too.</li>
                <li><strong>The keyboard is enough.</strong> Select with G, then J and K or the arrows; skip with X, undo with {UNDO}. Press ? for all the keys.</li>
                <li><strong>Errors show where they are.</strong> They name the ingredient and the line, also if the program is in an ingredient above, and a button goes there. The recipe stops at an error, or goes on without the models that failed: it is in the menu ··· of the ingredient.</li>
                <li><strong>On small screens.</strong> On a phone, the editor shows one part at a time; on a tablet held upright, Add takes the place of the list of operations.</li>
                <li><strong>Clingo 6.</strong> A development version, as it is not released yet: more memory (4 GB, or 16 from the options), and clearer errors. Among many models, it can find another one first. Programs with <code>not p(_)</code> still work, although it is now <code>not p(*)</code>. Integer divisions round down: <code>-7/2</code> is -4, it was -3.</li>
                <li><strong>Decimals.</strong> Programs can have <code>1.5</code>, with exact sums, also in <code>#sum</code> and <code>#minimize</code>. <code>X = 0.0..1.0</code> goes by 0.1, the last digit written. <code>7/2</code> is 3, <code>7.0/2</code> is 3.5; <code>1</code> and <code>1.0</code> are different terms. Only the clingo of this page has them, not a remote one.</li>
            </ul>
        </details>
        {#if all_versions}
            <p class="mt-3 mb-0">
                Links made before version 2 open as they did, and offer a copy of the recipe in this version.
                The <a href="{V1_ADDRESS}/" target="_blank">previous version</a> is still there.
            </p>
        {/if}
    </ModalBody>
    <ModalFooter>
        <Button color="primary" onclick={close}>Close</Button>
    </ModalFooter>
</Modal>

<style>
    details {
        padding: 0.5rem 0;
        border-top: 1px solid var(--color-base-300);
    }

    summary {
        cursor: pointer;
        font-weight: 500;
    }

    details[open] > summary {
        margin-bottom: 0.5rem;
    }

    .news {
        margin: 0 0 1rem;
        padding-left: 1.125rem;
        list-style: disc;
    }

    .news li {
        margin-bottom: 0.375rem;
    }

    .moved {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
        gap: 0.5rem 1rem;
        margin: 0.5rem 0;
    }

    .moved dt {
        font-weight: 400;
        color: var(--color-secondary);
    }

    .moved dd {
        margin: 0;
    }
</style>
