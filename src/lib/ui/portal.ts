/** Move an element to <body>: overlays (modals, popovers) escape scrolling and transformed ancestors. */
export function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
        destroy() {
            node.remove();
        },
    };
}
