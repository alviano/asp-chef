<script>
  // fonts and icons from npm, served with the app (no stylesheets from CDNs, which delay the start of the app)
  import '@fontsource/roboto/400.css';
  import '@fontsource/roboto/500.css';
  import '@fontsource/roboto/700.css';
  import '@fontsource/paytone-one/400.css';
  import '@fontsource/rock-salt/400.css';
  import 'bootstrap-icons/font/bootstrap-icons.min.css';
  import '../app.css';
  import { Button, Container, Offcanvas, Row } from "$lib/ui";
  import {resolve} from "$app/paths";
  import { Keybindings } from 'dumbo-svelte';
  import {settings} from "$lib/state.svelte";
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
  isOpen={!settings.privacy_policy}
  backdrop={false}
  placement="bottom"
>
  <p>We have cookies! They are technical cookies... read more on our <a href={resolve('/privacy-policy')}>privacy policy</a>.</p>
  <Row class="m-3">
    <Button color="primary" onclick={() => settings.privacy_policy = 'accepted'}>Accept and close</Button>
  </Row>
</Offcanvas>