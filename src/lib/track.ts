/**
 * Reads its arguments, and does nothing else: in an effect, the values read become dependencies, so the effect runs
 * again when they change (e.g., `track(ui.recipe_input, ui.encode_input)` in an effect that reads them only later).
 */
export function track(..._values: unknown[]): void { /* reading the arguments is the point */ }
