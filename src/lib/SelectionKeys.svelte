<script lang="ts">
    // The keys that select an ingredient, when no field is in use: G, J, K, its number, + or - and how many, Enter, Shift+Backspace and
    // Esc. If one is selected, also the arrows (else they scroll), and with Ctrl Shift they move it.
    import {current_index, edit_clicked, edit_selected, ingredient_around, jump_is_complete, jump_target, next_index, outlined_index, select, select_next, selected_index,
        selection, type_jump} from "$lib/selection.svelte";
    import {end_step} from "$lib/history.svelte";
    import {INTERCEPTOR} from "$lib/insertion";
    import {is_phone} from "$lib/phone.svelte";
    import {Recipe} from "$lib/recipe";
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
    };

    /** The selected ingredient, or the one used last (it has an outline too). Then the next one is selected, to go on: not the line of new ingredients. */
    async function remove() {
        const index = outlined_index();
        if (index === -1 || ui.readonly_ingredients) {
            return;
        }
        end_step();     // each removal has its undo, also if they are quick
        if ($recipe[index].operation === INTERCEPTOR && index > 0) {    // if the recipe stops at the line, it still does
            Recipe.move_stop($recipe[index].id, $recipe[index - 1].id);
        }
        Recipe.remove_operation(index);
        await tick();
        const is_ingredient = ({operation}: {operation: string}) => operation !== INTERCEPTOR;
        const next = $recipe.findIndex((ingredient, i) => i >= index && is_ingredient(ingredient));
        select(next !== -1 ? next : $recipe.findLastIndex(is_ingredient));
    }

    /** The selected ingredient, or the one used last, goes above the previous one or below the next one: it is selected, to go on. */
    async function move(step: 1 | -1) {
        const index = outlined_index(), to = index === -1 ? -1 : next_index(index, step);
        if (to === -1 || ui.readonly_ingredients) {
            return;
        }
        end_step();     // each move has its undo
        Recipe.move_operation(index, to);
        await tick();
        select(to);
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
            // without a selection they scroll (AspChef.svelte); with Shift they are for a selection of many, not there yet
            if (!event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && selected_index() !== -1) {
                select_next(event.key === 'ArrowUp' ? -1 : 1);
                return true;
            }
            keys[event.uKey]?.();
            return event.uKey in keys;
        }]);
    });
    onDestroy(() => {
        clearTimeout(timeout);
        selection.id = selection.added = undefined;
        selection.jump = '';
        $keydown = $keydown.filter(([key]) => key !== uuid);
    });

    const nothing_in_use = () => document.activeElement === null || document.activeElement === document.body;

    // when it is known: not between losing the focus and giving it to something else. Also after every key and click, as Firefox
    // and Safari say nothing if what had the focus is removed (e.g., a window is closed)
    function read_focus() {
        setTimeout(() => {
            selection.focus_id = nothing_in_use() ? undefined : ingredient_around(document.activeElement);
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
            selection.id = undefined;
        } else {
            const id = ingredient_around(document.activeElement);
            leaving = setTimeout(() => {
                selection.last = id ?? selection.last;
                if (id !== undefined && nothing_in_use()) {
                    selection.id = selection.last = id;
                }
            });
        }
    }

    // who uses something else, with the mouse or the keyboard, does not need the selection; windows are above the page
    function use(event: Event) {
        const element = event.target instanceof Element ? event.target : null;
        if (!element?.closest('dialog')) {
            selection.id = selection.added = undefined;
            selection.last = ingredient_around(element) ?? selection.last;
        }
    }
    // a click on the title of an ingredient selects it; what is in use elsewhere is not anymore (the title takes no focus)
    function click(event: MouseEvent) {
        const element = event.target instanceof Element ? event.target : null;
        const id = element?.closest('.ingredient-header') && !element.closest('button, a, input, .ingredient-actions') ? ingredient_around(element) : undefined;
        if (id !== undefined && !is_phone() && !ui.readonly_ingredients) {
            (document.activeElement as HTMLElement | null)?.blur();
            selection.id = selection.last = id;
        } else if (!(event instanceof PointerEvent && event.pointerType === 'touch')) {
            edit_clicked(element);
        }
    }
</script>

<svelte:window onclickcapture={(event) => { click(event); read_focus(); }} onkeydowncapture={escape} onkeydown={move_keys} onkeyupcapture={read_focus} onpointerdowncapture={use} onfocusincapture={(event) => { use(event); read_focus(); }} onfocusoutcapture={read_focus} />

<div role="status" class="sr-only">{selected === -1 ? '' : `${name(selected)} selected`}</div>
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
