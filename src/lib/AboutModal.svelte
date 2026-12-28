<script lang="ts">
    import {Button, Modal, ModalBody, ModalFooter, ModalHeader} from "$lib/ui";
    import {version_text} from "$lib/app_version";
    import {consts} from "$lib/consts";
    import logo from "$lib/images/logo.webp";
    import {page} from '$app/state';

    let {open = $bindable(false)}: {open?: boolean} = $props();

    const close = () => { open = false; };
</script>

<Modal isOpen={open} toggle={close}>
    <ModalHeader toggle={close}>What is ASP Chef?</ModalHeader>
    <ModalBody>
        <img class="block mx-auto mb-3" src={logo} alt="The logo of ASP Chef: a chef with sunglasses beside a red pepper" width="200" height="208" />
        <p>
            ASP Chef is a simple, intuitive web app for analysing answer sets without having to deal with complex tools or
            programming languages.
        </p>
        {#if page.url.origin === consts.DOMAIN}
            <p>
                Concept, idea and first implementation proudly brought to you by Mario Alviano, Davide Cirimele and
                Luis Angel Rodriguez Reiners.
            </p>
            <p>It is open source: more details on <a href="https://github.com/alviano/asp-chef" target="_blank">GitHub</a>.</p>
        {/if}
        <p>New here? Have a look at the <a href="/s" target="_blank">examples and tutorials</a>.</p>
        <p class="small text-secondary mb-0" data-testid="About-version">{version_text}</p>
    </ModalBody>
    <ModalFooter>
        <Button color="primary" onclick={close}>Close</Button>
    </ModalFooter>
</Modal>
