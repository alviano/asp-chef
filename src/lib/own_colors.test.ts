import {describe, expect, it} from "vitest";
import {has_own_colors} from "./own_colors";

describe("own colors", () => {
    it.each([
        '<p style="color: red">x</p>',
        '<div style="padding: 1em; background-color: #eee">x</div>',
        '<style>td { border: 0 }</style>',
        '<td bgcolor="yellow">x</td>',
        '<svg><path d="M0 0"></path></svg>',
    ])('%s', html => expect(has_own_colors(html)).toBe(true));

    it.each([
        '<p>style="color: red"</p>'.replaceAll('"', '&quot;'),
        '<p class="text-danger bg-light">x</p>',
        '<div style="width: 50%">the color</div>',
        '',
    ])('not in %s', html => expect(has_own_colors(html)).toBe(false));
});
