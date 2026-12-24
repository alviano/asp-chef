// The rounded buttons at the top and at the bottom of the recipe, that go to a line out of view.
const HEIGHT = 40;
// from top to bottom, wherever they are
const ORDER = ['Interceptor-go', 'Place-input-go', 'Place-output-go', 'RecipePanel-stop-go'];

/** Where the button is: in the row nearest to the edge in which it does not cover the previous ones. */
export function pill_top(name: string, column: DOMRect, above: boolean, left: number, width: number): number {
    const index = ORDER.indexOf(name);
    const previous = (above ? ORDER.slice(0, index) : ORDER.slice(index + 1))
        .map(other => document.querySelector(`[data-testid="${other}"]`)?.getBoundingClientRect())
        .filter(rect => rect && rect.left < left + width + 8 && left < rect.right + 8);
    const step = above ? HEIGHT : -HEIGHT;
    let top = above ? column.top + 8 : column.bottom - 44;
    while (previous.some(rect => Math.abs(rect.top - top) < 8)) {
        top += step;
    }
    return top;
}
