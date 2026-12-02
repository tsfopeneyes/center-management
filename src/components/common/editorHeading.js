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
