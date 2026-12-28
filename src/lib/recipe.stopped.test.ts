import {expect, test, vi} from "vitest";
import {recipe} from "$lib/stores";
import {Recipe} from "$lib/recipe";
import {ui} from "$lib/state.svelte";
import {Utils} from "$lib/utils";

test("the output of an ingredient that was stopped is not used by the next run", async () => {
    vi.spyOn(Utils, 'search_model').mockResolvedValue([] as any);
    vi.spyOn(Utils, 'clingo_terminate').mockResolvedValue(undefined);
    vi.spyOn(Utils, 'worker_terminate').mockResolvedValue(undefined);
    let finish: (models: any) => void;
    Recipe.register_operation_type('Slow', () => new Promise(resolve => { finish = resolve; }));
    recipe.set([{id: 's', operation: 'Slow', options: {apply: true, stop: false}}] as any);

    const first = Recipe.process('', false);
    await vi.waitFor(() => expect(finish).toBeDefined());
    await Recipe.abort();
    finish([[{str: 'Error: terminated.'}]]);
    await first;
    expect(Recipe.is_quick()).toBe(false);      // it did not finish: how long it takes is not known

    finish = undefined;
    const second = Recipe.process('', false);
    await vi.waitFor(() => expect(finish).toBeDefined());       // it is applied again
    finish([[{str: 'a'}]]);
    expect(await second).toEqual([[{str: 'a'}]]);
    expect(Recipe.models_after(0)).toEqual([[{str: 'a'}]]);
    expect(Recipe.is_quick()).toBe(true);
});

test("an error stops the recipe also when it is known from the previous run, until the ingredient goes on", async () => {
    let runs = 0;
    Recipe.register_operation_type('Fails', async (_input, _options, index, id) => {
        runs++;
        const res = [[{str: 'a'}]] as any;
        Recipe.operation_context(index, id).error(new Error('wrong'), res);
        return res;
    });
    const last = vi.fn(async (input: any) => input);
    Recipe.register_operation_type('Last', last);
    recipe.set([{id: 'f', operation: 'Fails', options: {apply: true}}, {id: 'l', operation: 'Last', options: {apply: true}}] as any);

    const stopped = [[{str: 'Stopped at #1. Fails'}, {str: 'Error: wrong'}]];
    Recipe.invalidate_cached_output(0);
    expect(await Recipe.process('', false)).toEqual(stopped);
    Recipe.invalidate_cached_output(1);
    expect(await Recipe.process('', false)).toEqual(stopped);
    expect([runs, last.mock.calls.length, ui.stopped_at]).toEqual([1, 0, 0]);
    expect(String(ui.errors_at_index[0])).toBe('Error: wrong');

    Recipe.toggle_continue_on_error(0);
    expect(await Recipe.process('', false)).toEqual([[{str: 'a'}]]);
    expect([runs, last.mock.calls.length, ui.stopped_at]).toEqual([2, 1, undefined]);
    expect(String(ui.errors_at_index[0])).toBe('Error: wrong');     // it is still shown

    Recipe.toggle_continue_on_error(0);
    expect(Recipe.id_of_ingredient(0)).toBe('f');
    expect(await Recipe.process('', false)).toEqual(stopped);
    expect(Recipe.models_after(1)).toEqual([]);     // not those of the previous run
});
