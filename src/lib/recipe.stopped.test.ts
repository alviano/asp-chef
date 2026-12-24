import {expect, test, vi} from "vitest";
import {recipe} from "$lib/stores";
import {Recipe} from "$lib/recipe";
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
