<script lang="ts">
    // A problem or a suggestion, for a new issue on GitHub: nothing is sent from here.
    import {tick} from "svelte";
    import {build, version} from "$lib/app_version";
    import {report_address, type Report} from "$lib/core/report";
    import {Recipe} from "$lib/recipe";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {Button, Icon, Input, Modal, ModalBody, ModalFooter, ModalHeader} from "$lib/ui";
    import {Utils} from "$lib/utils";

    let {open = $bindable(false)}: {open?: boolean} = $props();

    let kind: Report['kind'] = $state('problem');
    let text = $state('');
    let with_recipe = $state(false);        // what goes there is public
    let field: HTMLElement | undefined = $state();

    $effect(() => {
        if (open) {
            with_recipe = false;
            void tick().then(() => field?.focus());
        }
    });

    const errors = $derived($recipe.flatMap(({operation}, index) => {
        const error = ui.errors_at_index[index];
        return error ? [`#${index + 1}. ${operation}: ${error}`] : [];
    }));

    const close = () => { open = false; };

    async function go() {
        const {url, to_paste} = report_address({kind, text, version: `${version} (${build})`, browser: navigator.userAgent,
            ...(with_recipe ? {recipe: Recipe.as_url(), errors} : {})});
        if (to_paste) {
            try {
                await navigator.clipboard.writeText(to_paste);
                Utils.snackbar('It is long: paste the rest on GitHub, it is in your clipboard.');
            } catch {
                Utils.snackbar('It is too long, and it cannot be copied: make the text shorter, or leave out the recipe.');
                return;
            }
        }
        window.open(url, '_blank', 'noopener');
        text = '';
        close();
    }
</script>

<Modal isOpen={open} toggle={close}>
    <ModalHeader toggle={close}>Report or suggest</ModalHeader>
    <ModalBody>
        <div class="d-flex gap-3 mb-2" role="radiogroup" aria-label="What is it?">
            <Input type="radio" bind:group={kind} value="problem" label="A problem" />
            <Input type="radio" bind:group={kind} value="suggestion" label="A suggestion" />
        </div>
        <Input type="textarea" class="w-100" bind:value={text} bind:inner={field} rows={6} aria-label="Your message" data-testid="Report-text"
               placeholder={kind === 'problem' ? 'What did you do, and what happened? The first line is the title.' : 'What would you like? The first line is the title.'} />
        <div class="mt-2">
            <Input type="checkbox" bind:checked={with_recipe}
                   label={errors.length > 0 ? 'Add this recipe, with its input and its errors' : 'Add this recipe, with its input'} />
        </div>
        <p class="report-note">
            It opens on GitHub, where you can still change it before you send it. You need a GitHub account, and
            <strong>everyone can read it</strong>: no private data.
        </p>
    </ModalBody>
    <ModalFooter>
        <Button outline class="no-underline" href="https://github.com/alviano/asp-chef/issues" target="_blank">See the others</Button>
        <Button color="primary" onclick={go} disabled={!text.trim()} data-testid="Report-go"><Icon name="box-arrow-up-right" /> Continue on GitHub</Button>
    </ModalFooter>
</Modal>

<style>
    .report-note {
        margin: 0.75rem 0 0;
        font-size: 0.8125rem;
        color: var(--color-secondary);
    }
</style>
