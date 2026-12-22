<script>
  import '../app.css';
  import { Button, Container, Offcanvas, Row } from "@sveltestrap/sveltestrap";
  import { Keybindings } from 'dumbo-svelte';
  import { privacy_policy } from '$lib/stores';
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   */

  /** @type {Props} */
  let { children } = $props();
</script>

<Container fluid class="vw-100 vh-100 p-0" style="overflow: hidden;">
  {@render children?.()}
</Container>

<Keybindings />

<Offcanvas
  header="Our Cookies and Your Privacy"
  scroll
  isOpen={!$privacy_policy}
  backdrop={false}
  placement="bottom"
>
  <p>We have cookies! They are technical cookies... read more on our <a href="/privacy-policy">privacy policy</a>.</p>
  <Row class="m-3">
    <Button color="primary" onclick={() => privacy_policy.set('accepted')}>Accept and close</Button>
  </Row>
</Offcanvas>