<script>
  import {Col, Row} from "@sveltestrap/sveltestrap";
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   */

  /** @type {Props} */
  let { children } = $props();
</script>

<Row class="vw-100 vh-100" style="overflow: hidden;">
  <Col class="vw-100 vh-100" style="overflow-y: scroll; margin-left: 1em;">
    {@render children?.()}
  </Col>
</Row>