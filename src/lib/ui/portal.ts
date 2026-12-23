/** Move an element to <body> (`{@attach portal}`): overlays (modals, popovers) escape scrolling and transformed ancestors. */
export function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return () => node.remove();
}
