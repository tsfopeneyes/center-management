import { Mark } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

const sizes = { 1: '1.8em', 2: '1.5em' };

// An inline emphasis size is not a document heading. Keep semantic headings
// for whole paragraphs, and keep partial selections inline.
export const InlineHeading = Mark.create({
    name: 'inlineHeading',
    inclusive: false,
    addAttributes() {
        return { level: { default: 2, rendered: false } };
    },
    parseHTML() {
        return [1, 2].map(level => ({
            tag: `span[data-editor-heading="${level}"]`,
            // The generic TextStyle span must not swallow saved H1/H2 sizing.
            // Let it also read a color if both styles share the same element.
            priority: 60,
            consuming: false,
            attrs: { level },
        }));
    },
    renderHTML({ mark }) {
        const level = mark.attrs.level === 1 ? 1 : 2;
        return ['span', {
            'data-editor-heading': String(level),
            style: `font-size: ${sizes[level]}; font-weight: 700; line-height: 1.15`,
        }, 0];
    },
});

function hasPartialBlock(state) {
    const { from, to } = state.selection;
    let partial = false;
    state.doc.nodesBetween(from, to, (node, pos) => {
        if (!node.isTextblock) return !partial;
        const start = pos + 1;
        const end = start + node.content.size;
        if (start < to && end > from &&
            (from > start || to < end || !['paragraph', 'heading'].includes(node.type.name))) {
            partial = true;
        }
        return false;
    });
    return partial;
}

export function applyEditorHeading(editor, level) {
    const { selection } = editor.state;
    if (!selection.empty && !(selection instanceof TextSelection)) return false;
    if (!selection.empty && hasPartialBlock(editor.state)) {
        const chain = editor.chain().focus();
        return (editor.isActive('inlineHeading', { level })
            ? chain.unsetMark('inlineHeading')
            : chain.setMark('inlineHeading', { level })).run();
    }
    const chain = editor.chain().focus().toggleHeading({ level });
    if (!selection.empty) chain.unsetMark('inlineHeading');
    return chain.run();
}

// A heading is bold by default. This mark lets the author opt out of the
// default weight without removing the heading or altering its size.
export const EditorNormalWeight = Mark.create({
    name: 'editorNormalWeight',
    priority: 90,
    inclusive: true,
    parseHTML() {
        return [{ tag: 'span[data-editor-normal-weight="true"]', priority: 65, consuming: false }];
    },
    renderHTML() {
        return ['span', { 'data-editor-normal-weight': 'true', style: 'font-weight: 400' }, 0];
    },
});

function weightContext({ doc, selection, storedMarks }) {
    const inspect = (marks, parent) => {
        const has = name => marks.some(mark => mark.type.name === name);
        const heading = parent?.type.name === 'heading' || has('inlineHeading');
        const bold = !has('editorNormalWeight') && (heading || has('bold'));
        return { heading, bold, explicitNormal: has('editorNormalWeight') };
    };
    if (selection.empty) return [inspect(storedMarks ?? selection.$from.marks(), selection.$from.parent)];
    const result = [];
    doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
        if (node.isText && pos < selection.to && pos + node.nodeSize > selection.from) result.push(inspect(node.marks, parent));
    });
    return result;
}

export function isEditorBold(editor) {
    const selected = weightContext(editor.state);
    return selected.length > 0 && selected.every(piece => piece.bold);
}

export function toggleEditorBold(editor) {
    const selected = weightContext(editor.state);
    const chain = editor.chain().focus();
    if (!selected.some(piece => piece.heading || piece.explicitNormal)) return chain.toggleBold().run();
    if (selected.every(piece => piece.bold)) return chain.unsetMark('bold').setMark('editorNormalWeight').run();
    return chain.unsetMark('editorNormalWeight').setMark('bold').run();
}
