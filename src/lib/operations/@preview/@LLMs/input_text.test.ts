import {Base64} from 'js-base64';
import {describe, expect, it} from 'vitest';
import {has_read_input, input_lines, readable_input} from './input_text';

describe('The input for a model', () => {
    it('has its encoded texts decoded', () => {
        const text = readable_input(`a. __base64__("${Base64.encode('name;città\nP1;Rende')}"). __base64__("//79").`);
        expect(text).toContain('a. __base64__("<the text 1 below, encoded>"). __base64__("//79").');
        expect(text).toContain('Text 1, decoded:\nname;città\nP1;Rende');
        expect(readable_input('link(a,b).')).toBe('link(a,b).');
    });

    it('says how many lines there are', () => {
        expect(input_lines(' ', 1, 80)).toBe('The input is empty.');
        expect(input_lines('a.\nb.', 1, 80)).toBe('Input lines 1 to 2 (the whole input):\n\na.\nb.');
        expect(input_lines('a.\nb.\nc.', 2, 2)).toBe('Input lines 2 to 2 of 3:\n\nb.');
        expect(input_lines('a.', 81, 160)).toBe('The input has only 1 lines.');
    });

    it('is known if its lines are in the chat, until it changes', () => {
        const chat = ['read the input', `SYSTEM: The list is above.\n\n${input_lines('a.\nb.', 1, 80)}`];
        expect(has_read_input('a.\nb.', chat)).toBe(true);
        expect(has_read_input('a.\nc.', chat)).toBe(false);
        expect(has_read_input('a.\nb.', ['Input lines 1 to 2'])).toBe(false);
    });
});
