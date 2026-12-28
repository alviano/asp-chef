<script lang="ts">
    // A guided tour that cooks a small recipe, one step at a time. The page stays usable: the recipe is a real one.
    // It starts only with an empty recipe (see AspChef.svelte), so that the work of the user is never replaced.
    import {onMount, tick} from "svelte";
    import {Button, portal} from "$lib/ui";
    import {Recipe} from "$lib/recipe";
    import {SHORTCUT} from "$lib/shortcut";
    import {has_mouse, is_phone, is_tablet, show_part, type Part} from "$lib/phone.svelte";
    import {ui} from "$lib/state.svelte";

    let {onclose}: {onclose: () => void} = $props();

    interface Step {
        title: string;
        text: string;
        part: Part;     // on a phone, the one that is shown
        target: () => Element | null;   // the highlighted part of the page
        cook?: () => Promise<void> | void;   // what the step adds to the recipe (once, also if the user goes back)
    }

    const MAP = 'border(calabria,basilicata).\nborder(basilicata,campania).\nborder(basilicata,puglia).\nborder(campania,puglia).';

    const COLORING = `region(X) :- border(X,_).
region(X) :- border(_,X).

% one color for each region...
{color(X,tomato); color(X,gold); color(X,skyblue)} = 1 :- region(X).

% ... different from its neighbors
:- border(X,Y), color(X,C), color(Y,C).`;

    const DRAWING = `__graph__(defaults, node_radius(35)).
__graph__(node(X), label(X), color(C)) :- color(X,C).
__graph__(link(X,Y), undirected) :- border(X,Y).`;

    const by_id = (id: string) => document.querySelector(`[data-testid="${id}"]`);
    const ingredient = (index: number) => document.querySelectorAll('[data-testid="Operation"]')[index] ?? null;

    async function add(operation: string, options: object) {
        await Recipe.add_operation(operation, {...Recipe.operation_default_options(operation), ...options});
    }

    const steps: Step[] = [
        {
            title: 'The input',
            text: 'Every recipe starts from some facts. Here are four regions of Italy, and which ones share a border: '
                + 'we want to color them so that neighbors have different colors.',
            part: 'input',
            target: () => by_id('InputPanel'),
            cook: () => { ui.recipe_input = MAP; },
        },
        {
            title: 'The operations',
            text: is_phone() || is_tablet() ? 'Add shows your ingredients, with a search field and what each of them does. '
                + 'We need Search Models, which runs an ASP program.'
                : 'These are your ingredients: a click adds one to the recipe. There are many, so use the filter at the '
                + 'top, and hover over a name to read what it does. We need Search Models, which runs an ASP program.',
            part: 'recipe',
            target: () => by_id(is_phone() ? 'PhoneBar-add' : is_tablet() ? 'TopBar-add' : 'OperationsPanel-list'),
        },
        {
            title: 'The recipe',
            text: 'Here is Search Models, with a program of a few rules. The input reaches it from above, and its result '
                + 'goes to the next ingredient. You can edit the rules: the recipe runs again after each change.',
            part: 'recipe',
            target: () => ingredient(0),
            cook: () => add('Search Models', {rules: COLORING, height: 230}),
        },
        {
            title: 'The output',
            text: 'The result of the last ingredient: the input, and a color for each region. It is an answer set of our '
                + 'program. Change “Models to find” in the ingredient, and you get other colorings.',
            part: 'output',
            target: () => by_id('OutputPanel'),
        },
        {
            title: 'Between ingredients',
            text: 'Here you read how many models go on to the next step: a click shows them. ' + (is_phone()
                ? 'The button + adds an ingredient in this place.'
                : `Move the pointer here to find more buttons: + adds an ingredient in this place. From the keyboard, press ${SHORTCUT}.`),
            part: 'recipe',
            target: () => by_id('IngredientGap'),
        },
        {
            title: 'More ingredients',
            text: 'Two more ingredients draw the result: some rules describe a graph, and Graph shows it. '
                + 'Other operations make charts, tables and texts, or call other tools.',
            part: 'recipe',
            target: () => ingredient(2) ?? ingredient(1),
            cook: async () => {
                await add('Search Models', {rules: DRAWING, height: 90});
                await add('Graph', {height: 260});
            },
        },
        // with a finger there is no Shift
        ...(is_phone() || !has_mouse() ? [] : [{
            title: 'Several at once',
            text: 'The last two ingredients work together. Click on the title of one, then hold Shift and click on the title of the other: '
                + 'a bar groups them into one Recipe, skips or copies them. Try it, or go on.',
            part: 'recipe' as Part,
            target: () => document.getElementById('recipe_panel_column'),     // with the bar
        }]),
        {
            title: 'Bon appétit!',
            text: 'Your recipe is saved in the address of this page. Share gives a link to it, or to a page with only the results. '
                + 'Now change this recipe as you like, or remove all ingredients with the menu ··· and start yours.',
            part: 'recipe',
            target: () => by_id('TopBar'),
        },
    ];

    let current = $state(0);
    let cooked = -1;
    let busy = $state(false);
    const step = $derived(steps[current]);
    const last = $derived(current === steps.length - 1);

    let card: HTMLElement | undefined = $state();
    let spot = $state({top: 0, left: 0, width: 0, height: 0});
    let position = $state({top: 0, left: 0});

    const GAP = 12;

    // scrolls to the highlighted part, and again if it grows (e.g., a graph is drawn when the recipe has run); then the
    // user can scroll. A part higher than the window (the operations) is already visible.
    let shown_height = 0;
    function show_target() {
        const target = step.target();
        const height = target?.getBoundingClientRect().height ?? 0;
        if (height > shown_height) {
            shown_height = height;
            if (height < window.innerHeight) {
                target.scrollIntoView({block: 'nearest'});
            }
        }
    }

    // the highlighted part, and the card in the free space next to it (over it, if there is none)
    function place() {
        if (!card) {
            return;
        }
        const width = window.innerWidth, height = window.innerHeight;
        const card_width = card.offsetWidth, card_height = card.offsetHeight;
        show_target();
        const rect = step.target()?.getBoundingClientRect();
        const top = Math.max(rect?.top ?? 0, 0), left = Math.max(rect?.left ?? 0, 0);
        const bottom = Math.min(rect?.bottom ?? 0, height), right = Math.min(rect?.right ?? 0, width);
        spot = {top, left, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0)};

        let x = (width - card_width) / 2, y = (height - card_height) / 2;
        if (rect) {
            if (right + card_width + GAP * 2 <= width) {
                [x, y] = [right + GAP, top];
            } else if (left - card_width - GAP * 2 >= 0) {
                [x, y] = [left - card_width - GAP, top];
            } else if (bottom + card_height + GAP * 2 <= height) {
                [x, y] = [left, bottom + GAP];
            } else if (top - card_height - GAP * 2 >= 0) {
                [x, y] = [left, top - card_height - GAP];
            } else {
                [x, y] = [right - card_width - GAP, bottom - card_height - GAP];
            }
        }
        position = {
            top: Math.max(GAP, Math.min(y, height - card_height - GAP)),
            left: Math.max(GAP, Math.min(x, width - card_width - GAP)),
        };
    }

    async function go(index: number) {
        if (busy) {
            return;
        }
        busy = true;
        try {
            if (index > cooked) {
                cooked = index;
                await steps[index].cook?.();
            }
            current = index;
            await show_part(steps[index].part);
            shown_height = 0;
            place();
            card?.focus();      // read by screen readers; Tab goes to its buttons
        } finally {
            busy = false;
        }
    }

    onMount(() => {
        go(0);
        // ingredients are loaded on use, and change size when the recipe runs
        const interval = setInterval(place, 100);
        return () => clearInterval(interval);
    });
</script>

<svelte:window onresize={place} onkeydown={(event) => { if (event.key === 'Escape') { onclose(); } }} />

<div {@attach portal} class="tour-spot" style="top: {spot.top}px; left: {spot.left}px; width: {spot.width}px; height: {spot.height}px;"></div>
<div {@attach portal} bind:this={card} class="tour-card p-3" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-text"
     tabindex="-1" data-testid="Tour" style="top: {position.top}px; left: {position.left}px;">
    <h5 id="tour-title">{step.title}</h5>
    <p id="tour-text">{step.text}</p>
    {#if last}
        <p><a href="/s" target="_blank">Examples and tutorials</a> are one click away, also from the menu at the top right.</p>
    {/if}
    <div class="d-flex align-items-center gap-2">
        <small class="text-muted me-auto">{current + 1} of {steps.length}</small>
        {#if !last}
            <Button size="sm" outline onclick={onclose}>Close</Button>
        {/if}
        {#if current > 0}
            <Button size="sm" outline onclick={() => go(current - 1)}>Back</Button>
        {/if}
        <Button size="sm" color="primary" onclick={() => last ? onclose() : go(current + 1)}>{last ? 'Start cooking' : 'Next'}</Button>
    </div>
</div>

<style>
    /* the shadow darkens everything else; clicks go through it */
    .tour-spot {
        position: fixed;
        z-index: 1050;
        pointer-events: none;
        outline: 3px solid var(--color-primary);
        box-shadow: 0 0 0 200vmax rgba(0, 0, 0, 0.35);
    }

    .tour-card {
        position: fixed;
        z-index: 1060;
        width: 22rem;
        max-width: calc(100vw - 24px);
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
        border-radius: var(--radius-box);
        box-shadow: 0 0.5rem 1.5rem rgba(0, 0, 0, 0.3);
    }

    .tour-card:focus {
        outline: none;
    }
</style>
