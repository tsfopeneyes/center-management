import assert from 'node:assert/strict';
import { getSchema, isMarkActive } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextStyle from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { DOMParser } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { setBlockType } from '@tiptap/pm/commands';
import { EditorNormalWeight, InlineHeading, applyEditorHeading, isEditorBold, toggleEditorBold } from '../src/components/common/editorHeading.js';
import { surveyTemplateDefinition, validateDefinition } from '../src/utils/surveyModel.js';

const schema = getSchema([StarterKit, InlineHeading]);
const p = (...content) => schema.nodes.paragraph.create(null, content);
const txt = (text, marks) => schema.text(text, marks);
const br = schema.nodes.hardBreak.create();
const first = p(txt('before'), br, txt('heading', [schema.marks.italic.create()]), br, txt('after'));
const doc = schema.nodes.doc.create(null, [first, p(txt('second text'))]);
let state = EditorState.create({ doc });
const markType = schema.marks.inlineHeading;
const editor = {
    get state() { return state; },
    isActive: (name, attrs) => isMarkActive(state, name, attrs),
    chain() {
        const tr = state.tr;
        return {
            focus() { return this; },
            setMark(name, attrs) { tr.addMark(tr.selection.from, tr.selection.to, schema.marks[name].create(attrs)); return this; },
            unsetMark(name) { tr.removeMark(tr.selection.from, tr.selection.to, schema.marks[name]); return this; },
            toggleHeading({ level }) {
                setBlockType(schema.nodes[state.selection.$from.parent.type.name === 'heading' ? 'paragraph' : 'heading'], { level })(state, change => {
                    for (const step of change.steps) tr.step(step);
                });
                return this;
            },
            run() { state = state.apply(tr); return true; },
        };
    },
};
const select = (from, to = from) => { state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to))); };
function markedText() {
    const marked = [];
    state.doc.descendants(n => { if (n.isText && markType.isInSet(n.marks)) marked.push(n.text); });
    return marked;
}

select(8, 15);
assert.ok(applyEditorHeading(editor, 2));
assert.deepEqual(markedText(), ['heading']);
assert.equal(state.doc.firstChild.type.name, 'paragraph');
assert.equal(state.doc.firstChild.child(2).marks[0].type.name, 'italic');
assert.equal(state.doc.firstChild.child(3).type.name, 'hardBreak');
assert.ok(applyEditorHeading(editor, 2));
assert.deepEqual(markedText(), []);
const secondPos = first.nodeSize + 1;
select(secondPos + 6, 18);
assert.ok(applyEditorHeading(editor, 2));
assert.deepEqual(markedText(), ['ter', 'second']);
assert.equal(state.doc.lastChild.type.name, 'paragraph');
select(secondPos, secondPos + 11);
assert.ok(applyEditorHeading(editor, 2));
assert.equal(state.doc.lastChild.type.name, 'heading');
assert.equal(state.doc.lastChild.attrs.level, 2);
assert.deepEqual(markedText(), ['ter']);
assert.deepEqual(state.doc.toJSON().content[0].content.map(n => n.text || n.type), ['before', 'hardBreak', 'heading', 'hardBreak', 'af', 'ter']);
assert.equal(markType.spec.toDOM(markType.create({level:2}))[1]['data-editor-heading'],'2');

// Reopening HTML must keep the heading mark even with the generic styled-span parser.
const makeText = value => ({ nodeType: 3, nodeName: '#text', nodeValue: value });
function element(tag, attrs = {}, kids = []) {
    const styles = Object.fromEntries((attrs.style || '').split(';').map(pair => pair.split(':').map(s => s.trim())).filter(pair => pair.length === 2));
    const node = {
        nodeType: 1, nodeName: tag.toUpperCase(), tagName: tag.toUpperCase(), childNodes: kids,
        firstChild: kids[0] || null, style: { ...styles, length: Object.keys(styles).length, getPropertyValue: key => styles[key] || '' },
        getAttribute: key => attrs[key] ?? null, hasAttribute: key => Object.hasOwn(attrs, key),
        matches(selector) {
            const match = /^([a-z0-9]+)(?:\[([^=]+)="([^"]+)"\])?$/.exec(selector);
            return !!match && match[1] === tag && (!match[2] || attrs[match[2]] === match[3]);
        },
    };
    kids.forEach((child, i) => { child.parentNode = node; child.nextSibling = kids[i + 1] || null; });
    return node;
}
const reopenSchema = getSchema([StarterKit, InlineHeading, TextStyle, Color]);
const parser = DOMParser.fromSchema(reopenSchema);
for (const level of [1, 2]) {
    const headingType = reopenSchema.marks.inlineHeading;
    const [tag, attrs] = headingType.spec.toDOM(headingType.create({ level }));
    const opened = parser.parse(element('div', {}, [
        element('p', {}, [makeText('left '), element(tag, { ...attrs, style: attrs.style + '; color: #cf3a27' }, [makeText('selected')]), makeText(' right')]),
        element('h2', {}, [makeText('Block heading')]),
    ]));
    const block = opened.firstChild;
    assert.equal(block.textContent, 'left selected right');
    assert.equal(headingType.isInSet(block.firstChild.marks), undefined);
    assert.equal(headingType.isInSet(block.child(1).marks)?.attrs.level, level, 'Saved styled spans must restore the H1/H2 level');
    assert.equal(reopenSchema.marks.textStyle.isInSet(block.child(1).marks)?.attrs.color, '#cf3a27');
    assert.equal(headingType.isInSet(block.lastChild.marks), undefined);
    assert.equal(opened.lastChild.type.name, 'heading');
    assert.equal(opened.lastChild.attrs.level, 2);
}


const original = { title: 'Program feedback', legacySource: { table: 'surveys', id: 'source' }, defaultLink: 'untouched', questions: [
    { id: 'rating', title: 'How was it?', type: 'star', required: true, metric: 'satisfaction' },
    { id: 'pick', title: 'Pick one', type: 'choice', options: ['First', 'Second'], optionDetails: [{ title: 'Next' }, {}] }
] };
const copy = surveyTemplateDefinition(original);
assert.deepEqual(Object.keys(copy), ['title', 'questions']);
assert.ok(copy.title.startsWith(original.title));
assert.deepEqual(copy.questions, original.questions);
assert.equal(validateDefinition(copy), null);
copy.questions[1].optionDetails[0].title = 'changed';
copy.questions[1].options[0] = 'new';
assert.equal(original.questions[1].optionDetails[0].title, 'Next');
assert.equal(original.questions[1].options[0], 'First');
console.log('PASS: exact heading selection, toggle, real whole heading, and independent survey template definitions');


// Heading size and weight are independent, including selective inline headings.
const weightSchema = getSchema([StarterKit, InlineHeading, EditorNormalWeight, TextStyle]);
const boldMark = weightSchema.marks.bold;
const normalMark = weightSchema.marks.editorNormalWeight;
const inlineMark = weightSchema.marks.inlineHeading;
assert.ok(normalMark.rank > inlineMark.rank, 'Normal weight stays nested inside a sized heading');
const normalTag=normalMark.spec.toDOM(normalMark.create());
assert.equal(normalTag[1].style,'font-weight: 400');
for(const level of [1,2]) {
    for(const inline of [false,true]) {
        const block=inline
            ? weightSchema.nodes.paragraph.create(null,[weightSchema.text('before '),weightSchema.text('Title',[inlineMark.create({level}),boldMark.create()]),weightSchema.text(' after')])
            : weightSchema.nodes.heading.create({level},[weightSchema.text('Title')]);
        const weightDoc=weightSchema.nodes.doc.create(null,[block]);
        let ws=EditorState.create({doc:weightDoc,selection:TextSelection.create(weightDoc,inline?8:1,inline?13:6)});
        const mock={
            get state(){return ws},
            chain(){
                const tr=ws.tr;
                return {
                    focus(){return this},
                    setMark(name){tr.addMark(tr.selection.from,tr.selection.to,weightSchema.marks[name].create());return this},
                    unsetMark(name){tr.removeMark(tr.selection.from,tr.selection.to,weightSchema.marks[name]);return this},
                    run(){ws=ws.apply(tr);return true},
                };
            },
        };
        assert.ok(isEditorBold(mock),'Heading defaults to visually bold');
        toggleEditorBold(mock);
        assert.equal(isEditorBold(mock),false,'B off forces regular weight despite heading styling');
        const weighted=()=>ws.doc.firstChild.child(inline?1:0);
        assert.ok(normalMark.isInSet(weighted().marks));
        assert.equal(boldMark.isInSet(weighted().marks),undefined);
        if(inline) {
            assert.equal(inlineMark.isInSet(weighted().marks).attrs.level,level);
            assert.equal(ws.doc.firstChild.firstChild.marks.length,0);
            assert.equal(ws.doc.firstChild.lastChild.marks.length,0);
        } else assert.equal(ws.doc.firstChild.attrs.level,level);
        toggleEditorBold(mock);
        assert.ok(isEditorBold(mock),'B on restores bold');
        assert.equal(normalMark.isInSet(weighted().marks),undefined);
        assert.ok(boldMark.isInSet(weighted().marks));
    }
}
const weightParser=DOMParser.fromSchema(weightSchema);
const serializedInline=inlineMark.spec.toDOM(inlineMark.create({level:2}));
const reopenedWeight=weightParser.parse(element('div',{},[
    element('h2',{},[element(normalTag[0],normalTag[1],[makeText('regular whole heading')])]),
    element('p',{},[element(serializedInline[0],serializedInline[1],[element(normalTag[0],normalTag[1],[makeText('regular inline heading')])])]),
]));
assert.ok(normalMark.isInSet(reopenedWeight.firstChild.firstChild.marks),'Reopen regular H2');
assert.ok(normalMark.isInSet(reopenedWeight.lastChild.firstChild.marks),'Reopen regular inline H2');
assert.equal(inlineMark.isInSet(reopenedWeight.lastChild.firstChild.marks).attrs.level,2);
console.log('PASS: H1/H2 default bold, B off regular, B on bold, exact selection and reopened normal weight');
