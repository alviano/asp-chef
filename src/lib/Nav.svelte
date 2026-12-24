<script>
  import {Icon, Nav, Navbar, NavbarBrand, NavItem, NavLink} from '$lib/ui';
  import Popover from "$lib/Popover.svelte";
  import {consts} from "$lib/consts";
  import {page} from '$app/state';
  import {resolve} from '$app/paths';
</script>

<Navbar color="dark" expand="md" class="navbar-dark d-print-none" dark>
  <NavbarBrand href={resolve('/')} onclick={() => location.assign(resolve('/'))}>
    <span class="logo">
      ASP Chef
    </span>
  </NavbarBrand>
  <Nav class="ms-auto" navbar>
    <NavItem>
      <Popover title="Tour" value="Cook a small recipe, step by step (in a new tab).">
        <NavLink href="{resolve('/')}?tour" target="_blank"><Icon name="signpost-split" /></NavLink>
      </Popover>
    </NavItem>
    <NavItem>
      <Popover title="About">
        {#snippet value()}
            <div>
            <p>
              ASP Chef is a simple, intuitive web app for analysing answer sets without having to deal with complex tools or programming languages.
            </p>
            {#if page.url.host === new URL(consts.DOMAIN).host}
              <p>
                Concept, idea and first implementation proudly brought to you by Mario Alviano, Davide Cirimele and Luis Angel Rodriguez Reiners.
                Open source
              </p>
              <p>
                More details on the GitHub repository <code>https://github.com/alviano/asp-chef</code>.
              </p>
            {/if}
            <p>
              <strong>Click for some examples and tutorials!</strong>
            </p>
          </div>
        {/snippet}
        <NavLink href="/s" target="_blank"><Icon name="question-circle" /></NavLink>
      </Popover>
    </NavItem>
  </Nav>
</Navbar>

<style>
  .logo {
    font-family: 'Rock Salt', cursive;
  }
</style>
