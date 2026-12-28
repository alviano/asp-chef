// ASP in the editors: colors, and the models separator as a dashed line. The text does not change.
import {consts} from "$lib/consts";
import {HighlightStyle, StreamLanguage, type StringStream, syntaxHighlighting} from "@codemirror/language";
import {type Extension, RangeSetBuilder} from "@codemirror/state";
import {Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate} from "@codemirror/view";
import {tags} from "@lezer/highlight";

interface State {
    depth: number;                          // of the parentheses: at 0, a name is a predicate
    until: string | undefined;              // the end of a comment or of a script
}

export const asp_parser = {
    name: 'asp',
    startState: (): State => ({depth: 0, until: undefined}),
    copyState: (state: State): State => ({...state}),
    languageData: {commentTokens: {line: '%', block: {open: '%*', close: '*%'}}},
    tokenTable: {
        comment: tags.lineComment,
        string: tags.string,
        number: tags.number,
        directive: tags.keyword,
        variable: tags.variableName,
        name: tags.function(tags.variableName),
        separator: tags.contentSeparator,
    },
    token(stream: StringStream, state: State): string | null {
        if (state.until) {
            const comment = state.until === '*%';
            if (!comment && stream.match('#end')) {
                state.until = undefined;
                return 'directive';
            }
            if (stream.skipTo(state.until)) {
                if (comment) {
                    stream.match(state.until);
                    state.until = undefined;
                }
            } else {
                stream.skipToEnd();
            }
            return comment ? 'comment' : null;
        }
        if (stream.eatSpace()) {
            return null;
        }
        if (stream.match('%*')) {
            state.until = '*%';
            return 'comment';
        }
        if (stream.match(/^%.*/)) {
            return 'comment';
        }
        if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) {
            return 'string';
        }
        if (stream.match(/^#script\b/)) {
            state.until = '#end';
            return 'directive';
        }
        if (stream.match(/^#[a-z]+/) || stream.match(/^not\b/)) {
            return 'directive';
        }
        if (stream.match(/^\d+(?:\.\d+)?/)) {
            return 'number';
        }
        if (stream.match(/^(?:_*[A-Z][\w']*|_(?![\w']))/)) {
            return 'variable';
        }
        const name = stream.match(/^@?[_']*[a-z][\w']*/);
        if (name) {
            return stream.peek() === '(' || state.depth === 0 || (name as RegExpMatchArray)[0].startsWith('@') ? 'name' : null;
        }
        const char = stream.next();
        if (char === consts.SYMBOLS.MODELS_SEPARATOR) {
            state.depth = 0;
            return 'separator';
        }
        if (char === '(') {
            state.depth++;
        } else if (char === ')') {
            state.depth = Math.max(state.depth - 1, 0);
        } else if (char === '.' && stream.peek() !== '.' && !/\.\.$/.test(stream.string.slice(0, stream.pos))) {
            state.depth = 0;    // the end of a rule: a missing parenthesis does not change the next ones
        }
        return null;
    },
};

/** The colors of the theme, for the languages of all editors. */
export const code_colors = syntaxHighlighting(HighlightStyle.define([
    {tag: tags.lineComment, color: 'var(--color-secondary)', fontStyle: 'italic'},
    {tag: tags.string, color: 'var(--color-link)'},
    {tag: tags.number, color: 'var(--color-warning)'},
    {tag: tags.keyword, color: 'var(--color-code)'},
    {tag: tags.variableName, color: 'var(--color-variable)'},
    {tag: tags.function(tags.variableName), color: 'var(--color-info)'},
    {tag: tags.contentSeparator, color: 'var(--color-secondary)'},
    {tag: [tags.blockComment, tags.meta], color: 'var(--color-secondary)'},
    {tag: [tags.bool, tags.null, tags.atom, tags.typeName], color: 'var(--color-warning)'},
    {tag: [tags.propertyName, tags.attributeName], color: 'var(--color-variable)'},
    {tag: [tags.tagName, tags.heading], color: 'var(--color-info)'},
    {tag: [tags.link, tags.url, tags.regexp], color: 'var(--color-link)'},
]));

const separator_line = Decoration.line({class: 'cm-models-separator'});

function separators(view: EditorView): DecorationSet {
    const res = new RangeSetBuilder<Decoration>();
    for (const {from, to} of view.visibleRanges) {
        for (let position = from; position <= to;) {
            const line = view.state.doc.lineAt(position);
            if (line.text.trim() === consts.SYMBOLS.MODELS_SEPARATOR) {
                res.add(line.from, line.from, separator_line);
            }
            position = line.to + 1;
        }
    }
    return res.finish();
}

const separator_lines = ViewPlugin.fromClass(class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
        this.decorations = separators(view);
    }

    update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
            this.decorations = separators(update.view);
        }
    }
}, {decorations: plugin => plugin.decorations});

export const asp: Extension = [StreamLanguage.define(asp_parser), code_colors, separator_lines];
