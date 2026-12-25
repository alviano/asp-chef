<script>
    // Shown in the recipe panel while there are no ingredients: what is new in version 2 (more is in its "What's new")
    import {Button, Icon} from "$lib/ui";

    let {onopen} = $props();    // opens a copy of the recipe (here, of the input) in version 2

    const NEWS = [
        ['layers', 'See the models at each step', 'Click the number of models between two ingredients.'],
        ['signpost', 'Errors tell where they are', 'The ingredient, the line, often a hint, and a button that goes there.'],
        ['plus-circle', 'Add an ingredient where you want', 'Between two others, or by typing its name.'],
        ['share', 'Share a page', 'A link to a page with only what your readers need.'],
        ['moon-stars', 'Dark colors, and phones', 'A new look with fewer buttons, also on small screens.'],
        ['cpu', 'Clingo 6, with decimals', '1.5 is a number, sums are exact, and large programs have more memory.'],
    ];
</script>

<section class="m-3 p-3 bg-base-100 try-new-version" aria-label="Version 2" data-testid="TryNewVersion">
    <h4><Icon name="stars" /> ASP Chef 2 is ready to try</h4>
    <ul>
        {#each NEWS as [icon, title, text] (title)}
            <li><Icon name={icon} /><div><strong>{title}</strong><br>{text}</div></li>
        {/each}
    </ul>
    <Button color="primary" onclick={onopen}>Try version 2</Button>
    <p>It is a preview with a development version of clingo, and opens in a new tab. Your recipes stay here, and their links do not change.</p>
</section>

<style>
    .try-new-version {
        border-left: 4px solid var(--color-primary);
    }

    ul {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
        gap: 0.75rem 1.5rem;
        margin: 1rem 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: flex;
        gap: 0.75rem;
    }

    p {
        margin: 0.75rem 0 0;
    }
</style>
