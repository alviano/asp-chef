<script lang="ts">
    // A thin line at the bottom, until it is accepted: the page can already be used
    import {resolve} from "$app/paths";
    import {settings} from "$lib/state.svelte";
    import {Button} from "$lib/ui";
</script>

<section class="privacy-notice d-print-none" aria-label="Our cookies and your privacy" data-testid="PrivacyNotice">
    <p>We have cookies! They are technical cookies... read more on our <a href={resolve('/privacy-policy')}>privacy policy</a>.</p>
    <Button size="sm" color="primary" onclick={() => { settings.privacy_policy = 'accepted'; }}>Accept and close</Button>
</section>

<style>
    .privacy-notice {
        position: fixed;
        inset: auto 0 0;
        z-index: 1045;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.5rem 1rem;
        padding: 0.5rem 1rem;
        font-size: 0.875rem;
        background: var(--color-base-100);
        border-top: 1px solid var(--color-base-300);
    }

    /* on phones, above the bar with the parts of the recipe */
    :global(body:has(.phone-bar)) .privacy-notice {
        bottom: calc(3.8125rem + env(safe-area-inset-bottom));
    }

    p {
        margin: 0;
    }
</style>
