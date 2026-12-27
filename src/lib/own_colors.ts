/** Whether some HTML sets colors, that its author chose for a white page (the classes of the app follow the theme). */
export function has_own_colors(html: string): boolean {
    return /<style\b|<svg\b|\sstyle="[^"]*(?:\bcolor|\bbackground)[^"]*"|\s(?:bgcolor|color)="/i.test(html);
}
