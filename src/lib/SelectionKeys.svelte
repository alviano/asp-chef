<script lang="ts">
    // The keys that select an ingredient, when no field is in use: G, J, K, its number, + or - and how many, Enter, Shift+Backspace and
    // Esc. X skips, and the clipboard is for ingredients too. If one is selected, also the arrows (else they scroll). With Shift they select
    // many, and with Ctrl Shift they move what is selected.
    import {current_index, edit_clicked, edit_selected, extend, extend_to, ingredient_around, jump_is_complete, jump_target, next_index, outlined_index, outlined_range, place_index, select, select_next,
        select_range, selected_index, selected_range, selection, type_jump} from "$lib/selection.svelte";
    import {end_step} from "$lib/history.svelte";
    import {insertion_index, INTERCEPTOR} from "$lib/insertion";
    import {is_phone} from "$lib/phone.svelte";
    import {Recipe} from "$lib/recipe";
    import {copy_ingredients} from "$lib/copy_ingredients";
    import {ingredients_in, is_short, link_in, link_of, was_copied_here} from "$lib/ingredient_clipboard";
    import {Utils} from "$lib/utils";
    import {is_ingredient} from "$lib/selected";
    import PasteQuestion, {type PasteChoice, type PastedLink} from "$lib/PasteQuestion.svelte";
    import SelectionBar from "$lib/SelectionBar.svelte";
    import {release_shift} from "$lib/shift.svelte";
    import {move_step} from "$lib/shortcut";
    import {ui} from "$lib/state.svelte";
    import {recipe} from "$lib/stores";
    import {keydown} from "dumbo-svelte";
    import {onDestroy, onMount, tick} from "svelte";
    import {v4 as uuidv4} from "uuid";

    const PAUSE = 1000;     // ms
    let from = 0;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const name = (index: number) => $recipe[index] ? `#${index + 1}. ${$recipe[index].operation}` : '';
    const target = $derived(jump_target(selection.jump, selection.jump && from, $recipe.length));
    const selected = $derived($recipe.findIndex(({id}) => id === selection.id));
    const many = $derived.by(() => {
        void $recipe;
        const range = selected_range();
        return range && range.first < range.last ? range : undefined;
    });

    function end_jump(go: boolean) {
        clearTimeout(timeout);
        if (go && target !== undefined) {
            select(target, 'center');
        }
        selection.jump = '';
    }

    function type(text: string) {
        if (selection.jump === '') {
            from = current_index();
        }
        clearTimeout(timeout);
        selection.jump = text;
        release_shift();    // + can need it: it is not to remove
        if (jump_is_complete(text, $recipe.length)) {
            end_jump(true);
        } else {
            timeout = setTimeout(() => end_jump(true), PAUSE);
        }
    }

    const keys: Record<string, () => void> = {
        G: () => select(current_index()),
        J: () => select_next(-1),
        K: () => select_next(1),
        X: skip,
    };

    /** What is selected, or the one used last (it has an outline too). Then the next one is selected, to go on: not the line of new ingredients. */
    async function remove() {
        if (many && !ui.readonly_ingredients) {
            const {first, last} = many;
            Recipe.remove_many(first, last);
            await select_from(first);
            return;
        }
        const index = outlined_index();
        if (index === -1 || ui.readonly_ingredients) {
            return;
        }
        end_step();     // each removal has its undo, also if they are quick
        if ($recipe[index].operation === INTERCEPTOR && index > 0) {    // if the recipe stops at the line, it still does
            Recipe.move_stop($recipe[index].id, $recipe[index - 1].id);
        }
        Recipe.remove_operation(index);
        await select_from(index);
    }

    async function select_from(index: number) {
        selection.id = selection.anchor = undefined;
        await tick();
        const next = $recipe.findIndex((ingredient, i) => i >= index && is_ingredient(ingredient));
        select(next !== -1 ? next : $recipe.findLastIndex(is_ingredient));
    }

    /** What is selected, or the one used last, goes above the previous one or below the next one: it is selected, to go on. */
    async function move(step: 1 | -1) {
        const range = outlined_range(), to = range ? next_index(step === -1 ? range.first : range.last, step) : -1;
        if (to === -1 || ui.readonly_ingredients) {
            return;
        }
        if (many) {
            const {first, last} = many, by = step === -1 ? to - first : to - last, end = selected_index();
            Recipe.move_many(first, last, to);
            await tick();
            select_range((end === first ? last : first) + by, end + by);
            return;
        }
        const index = range.first;
        end_step();     // each move has its undo
        Recipe.move_operation(index, to);
        await tick();
        select(to);
    }

    async function duplicate({first, last}: {first: number, last: number}) {
        const length = $recipe.length;
        Recipe.duplicate_many(first, last);
        await tick();
        select_range(last + 1, last + $recipe.length - length);     // the copies
    }

    async function group({first, last}: {first: number, last: number}) {
        Recipe.group_many(first, last);
        await tick();
        select(first);
    }

    /** What is selected, or the one used last: skipped, or used again. */
    function skip() {
        const range = outlined_range();
        if (range && !ui.readonly_ingredients && $recipe.slice(range.first, range.last + 1).some(is_ingredient)) {
            Recipe.skip_many(range.first, range.last);
        }
    }

    // the clipboard: not of who selected some text, or is in a field or in a window
    const for_ingredients = () => nothing_in_use() && !document.querySelector('dialog[open]') && document.getSelection()?.isCollapsed !== false;

    function copy(event: ClipboardEvent) {
        const range = selected_range();
        if (range === undefined || !for_ingredients() || (event.type === 'cut' && ui.readonly_ingredients)) {
            return;
        }
        void copy_ingredients(range.first, range.last, event);
        if (event.type === 'cut') {
            void select_from(range.first);
        }
    }

    // Safari sends the events above only if these say that there is something to do
    function before_clipboard(event: Event) {
        if (for_ingredients() && (event.type === 'beforecopy' || !ui.readonly_ingredients) && (event.type === 'beforepaste' || selected_range() !== undefined)) {
            event.preventDefault();
        }
    }

    let question = $state.raw<PastedLink | undefined>();

    async function paste(event: ClipboardEvent) {
        if (!for_ingredients() || ui.readonly_ingredients) {
            return;
        }
        const text = event.clipboardData?.getData('text/plain').trim() ?? '';
        if (text === '') {
            return;
        }
        event.preventDefault();
        const url = link_in(text);
        if (url === undefined) {
            Utils.snackbar("Nothing to paste here: copy some ingredients, or a link to a recipe");
            return;
        }
        let found: ReturnType<typeof ingredients_in>;
        try {
            found = ingredients_in(is_short(url) ? await Recipe.expand_if_short_link(text) : text);
        } catch (error) {
            Utils.snackbar("Cannot paste the ingredients of this link", {body: String(error), color: 'error'});
            return;
        }
        const {ingredients, has_input, replaces_input} = found;
        if (ingredients.length === 0) {
            Utils.snackbar("There are no ingredients in this link");
            return;
        }
        let added = ingredients;
        const near = $recipe[place_index()]?.id;    // now: the question takes the focus
        if (!await was_copied_here(text)) {
            const choice = await new Promise<PasteChoice | undefined>(resolve => {
                question = {how_many: ingredients.length, operations: operations_of(ingredients), has_input, onchoice: resolve};
            });
            question = undefined;
            await tick();
            if (choice === undefined || ui.readonly_ingredients) {
                return;
            }
            if (choice === 'recipe') {
                added = [Recipe.nested_recipe(replaces_input ? link_of(ingredients) : text)];   // a short link is still short
            }
        }
        const place = $recipe.findIndex(({id}) => id === near), index = insertion_index($recipe, place === -1 ? undefined : place + 1);
        const how_many = Recipe.paste(index, added);
        await tick();
        select_range(index, index + how_many - 1);
    }

    /** Their names, if they are known: what is in a link can be any text. */
    function operations_of(ingredients: {operation: string}[]) {
        const names = [...new Set(ingredients.map(({operation}) => Recipe.has_operation_type(operation) ? operation : 'unknown'))];
        return names.slice(0, 8).join(', ') + (names.length > 8 ? ` and ${names.length - 8} more` : '');
    }

    function move_keys(event: KeyboardEvent) {      // the keys of $keydown are without Ctrl
        const step = move_step(event);
        // who has selected some text changes how much of it with these keys
        if (step !== undefined && nothing_in_use() && !document.querySelector('dialog[open]') && document.getSelection()?.isCollapsed !== false) {
            event.preventDefault();
            end_jump(false);
            void move(step);
        }
    }

    const uuid = uuidv4();
    onMount(() => {
        const listeners = Object.entries({copy, cut: copy, paste, beforecopy: before_clipboard, beforecut: before_clipboard, beforepaste: before_clipboard}) as [string, (event: Event) => void][];
        listeners.forEach(([type, listener]) => document.addEventListener(type, listener));
        return () => listeners.forEach(([type, listener]) => document.removeEventListener(type, listener));
    });
    onMount(() => {
        $keydown.push([uuid, (event) => {
            if ($recipe.length === 0) {
                return false;
            }
            const text = type_jump(selection.jump, event.key);
            if (text !== undefined) {
                type(text);
                return true;
            }
            if (event.key === 'Shift') {
                return false;
            }
            const jumping = selection.jump !== '';
            end_jump(event.key === 'Enter');
            if (jumping && event.key === 'Enter') {
                return true;
            }
            if (event.key === 'Enter' && selected_index() !== -1) {
                edit_selected();
                return true;
            }
            if (event.key === 'Backspace' && event.shiftKey && !event.repeat && !jumping) {
                remove();
                return true;
            }
            const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : undefined;
            if (step && event.shiftKey) {
                if (document.getSelection()?.isCollapsed === false) {
                    return false;       // they change how much text is selected
                }
                (ui.readonly_ingredients ? select_next : extend)(step);
                return true;
            }
            if (step && selected_index() !== -1) {      // else they scroll: AspChef.svelte
                select_next(step);
                return true;
            }
            keys[event.uKey]?.();
            return event.uKey in keys;
        }]);
    });
    onDestroy(() => {
        clearTimeout(timeout);
        selection.id = selection.anchor = selection.added = undefined;
        selection.jump = '';
        $keydown = $keydown.filter(([key]) => key !== uuid);
    });

    const nothing_in_use = () => document.activeElement === null || document.activeElement === document.body;

    // when it is known: not between losing the focus and giving it to something else. Also after every key and click, as Firefox
    // and Safari say nothing if what had the focus is removed (e.g., a window is closed)
    function read_focus() {
        setTimeout(() => {
            selection.focus_id = nothing_in_use() ? undefined : ingredient_around(document.activeElement);
            selection.in_filter = document.activeElement?.id === 'OperationsDetail-search';
            selection.focus = nothing_in_use() ? undefined : selection.focus_id !== undefined ? 'ingredient' : 'elsewhere';
        });
    }

    $effect(() => {
        void $recipe;       // what had the focus can be removed
        read_focus();
    });

    let leaving: ReturnType<typeof setTimeout> | undefined;

    // Esc leaves the field in use (dumbo-svelte): its ingredient is then selected. Again: nothing is.
    function escape(event: KeyboardEvent) {
        if (event.key !== 'Escape' || document.querySelector('dialog[open]')) {
            return;
        }
        clearTimeout(leaving);      // a quick second Esc: nothing is selected
        if (selection.jump !== '') {
            end_jump(false);
            event.stopPropagation();
        } else if (nothing_in_use()) {
            selection.id = selection.anchor = undefined;
        } else {
            const id = ingredient_around(document.activeElement);
            leaving = setTimeout(() => {
                selection.last = id ?? selection.last;
                if (id !== undefined && nothing_in_use()) {
                    selection.id = selection.last = id;
                    selection.anchor = undefined;
                }
            });
        }
    }

    const on_title = (element: Element | null) => !!element?.closest('.ingredient-header') && !element.closest('button, a, input, .ingredient-actions');
    let pressed = false;    // until the button is released
    const release = () => setTimeout(() => { pressed = false; });
    let start: number | undefined;      // where a click with Shift selects from

    // who uses something else, with the mouse or the keyboard, does not need the selection; windows are above the page
    function use(event: Event) {
        const element = event.target instanceof Element ? event.target : null;
        if (event.type === 'pointerdown') {     // before it is forgotten
            start = [selection.anchor, selection.id, selection.last].map(id => $recipe.findIndex(ingredient => ingredient.id === id)).find(index => index !== -1);
            // a press on the title of one of many can drag all of them: if it was a click, only that one is selected (below)
            const index = $recipe.findIndex(({id}) => id === (on_title(element) ? ingredient_around(element) : undefined));
            pressed = many !== undefined && !ui.readonly_ingredients && index >= many.first && index <= many.last;
        }
        if (!pressed && !element?.closest('dialog, .selection-bar')) {
            selection.id = selection.anchor = selection.added = undefined;
            selection.last = ingredient_around(element) ?? selection.last;
        }
    }
    // a click on the title of an ingredient selects it, with Shift also those between it and what was selected or in use; what is in use elsewhere is not anymore (the title takes no focus)
    function click(event: MouseEvent) {
        const element = event.target instanceof Element ? event.target : null;
        const id = on_title(element) ? ingredient_around(element) : undefined;
        if (id !== undefined && !is_phone() && !ui.readonly_ingredients) {
            (document.activeElement as HTMLElement | null)?.blur();
            if (event.shiftKey && start !== undefined) {
                extend_to($recipe.findIndex(ingredient => ingredient.id === id), start);
            } else {
                selection.id = selection.last = id;
                selection.anchor = undefined;
            }
        } else if (!(event instanceof PointerEvent && event.pointerType === 'touch')) {
            edit_clicked(element);
        }
    }
</script>

<svelte:window onclickcapture={(event) => { click(event); read_focus(); }} onkeydowncapture={escape} onkeydown={move_keys} onkeyupcapture={read_focus} onpointerdowncapture={use} onpointerupcapture={release} onpointercancelcapture={release} onfocusincapture={(event) => { use(event); read_focus(); }} onfocusoutcapture={read_focus} />

<div role="status" class="sr-only">{many ? `Selected from ${name(many.first)} to ${name(many.last)}` : selected === -1 ? '' : `${name(selected)} selected`}</div>
{#if many && !ui.readonly_ingredients && selection.jump === ''}
    <SelectionBar {...many} ongroup={() => group(many)} onskip={() => Recipe.skip_many(many.first, many.last)} onduplicate={() => duplicate(many)} oncopy={() => copy_ingredients(many.first, many.last)} onremove={remove} />
{/if}
{#if question}
    <PasteQuestion {...question} />
{/if}
{#if selection.jump !== ''}
    <div class="jump d-print-none" data-testid="SelectionKeys-jump">
        <kbd>{selection.jump}</kbd>
        {target === undefined ? (selection.jump === '-' ? 'How many above?' : 'How many below?') : name(target)}
    </div>
{/if}

<style>
    .jump {
        position: fixed;
        z-index: 1041;
        left: 50%;
        top: 4.5rem;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 0.625rem;
        max-width: calc(100vw - 2rem);
        padding: 0.5rem 1rem;
        border: 1px solid var(--color-base-300);
        border-radius: 0.5rem;
        font-size: 0.875rem;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
        box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 25%);
    }

    kbd {
        padding: 0;
        font-family: inherit;
        font-size: 1.125rem;
        font-weight: 600;
        color: var(--color-primary);
        background: none;
        box-shadow: none;
    }
</style>
