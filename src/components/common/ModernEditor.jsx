import React, { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent, BubbleMenu } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { Color } from '@tiptap/extension-color';
import TextStyle from '@tiptap/extension-text-style';
import { EditorNormalWeight, InlineHeading, applyEditorHeading, isEditorBold, toggleEditorBold } from './editorHeading';
import {
    Bold, Italic, Underline as UnderlineIcon,
    List, ListOrdered, Quote, Heading1, Heading2,
    AlignLeft, AlignCenter, AlignRight,
    Link as LinkIcon, Image as ImageIcon,
    Undo, Redo, Highlighter, Code, Pipette
} from 'lucide-react';

const MenuButton = ({ onClick, isActive, disabled, children, title, preserveSelection }) => (
    <button
        type="button"
        onClick={onClick}
        onMouseDown={preserveSelection ? event => event.preventDefault() : undefined}
        disabled={disabled}
        title={title}
        className={`p-2 rounded-lg transition-all ${isActive
            ? 'bg-blue-100 text-blue-600'
            : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
            } disabled:opacity-30 disabled:cursor-not-allowed`}
    >
        {children}
    </button>
);

import { Extension } from '@tiptap/core';

const SwapEnter = Extension.create({
    name: 'swapEnter',
    addKeyboardShortcuts() {
        return {
            'Enter': () => {
                // If it's a list item, we keep the default Tiptap behavior (split list item)
                if (this.editor.isActive('listItem')) {
                    return false; 
                }
                return this.editor.commands.setHardBreak();
            },
            'Shift-Enter': () => {
                if (this.editor.isActive('listItem')) {
                    return false;
                }
                return this.editor.commands.splitBlock();
            },
        };
    },
});

const LineHeight = Extension.create({
    name: 'lineHeight',
    addGlobalAttributes() {
        return [
            {
                types: ['paragraph', 'heading'],
                attributes: {
                    lineHeight: {
                        default: null,
                        parseHTML: element => element.style.lineHeight || null,
                        renderHTML: attributes => {
                            if (!attributes.lineHeight) {
                                return {};
                            }
                            return {
                                style: `line-height: ${attributes.lineHeight}`,
                            };
                        },
                    },
                },
            },
        ];
    },
    addCommands() {
        return {
            setLineHeight: (lineHeight) => ({ commands }) => {
                return commands.updateAttributes('paragraph', { lineHeight }) &&
                       commands.updateAttributes('heading', { lineHeight });
            },
            unsetLineHeight: () => ({ commands }) => {
                return commands.updateAttributes('paragraph', { lineHeight: null }) &&
                       commands.updateAttributes('heading', { lineHeight: null });
            },
        };
    },
});

const ModernEditor = ({ content, onChange, placeholder = '내용을 입력하세요...', onImageUpload = null }) => {
    const imageInputRef = useRef(null);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [isCodeView, setIsCodeView] = React.useState(false);
    const [recentColors, setRecentColors] = React.useState(['#f04438', '#3182f6', '#10b981', '#ff9c00', '#8b5cf6']);
    const debounceTimerRef = React.useRef(null);

    const handleColorChange = (color) => {
        editor.chain().focus().setColor(color).run();
        
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
            setRecentColors(prev => {
                const filtered = prev.filter(c => c.toLowerCase() !== color.toLowerCase());
                return [color, ...filtered].slice(0, 7);
            });
        }, 300); // 300ms debounce to wait for user to stop dragging
    };

    const handleClearColor = () => {
        editor.chain().focus().unsetColor().run();
    };
    const editor = useEditor({
        extensions: [
            SwapEnter,
            LineHeight,
            StarterKit,
            InlineHeading,
            EditorNormalWeight,
            Underline,
            Link.configure({
                openOnClick: false,
                HTMLAttributes: {
                    class: 'text-blue-600 underline cursor-pointer',
                },
            }),
            Image.configure({
                HTMLAttributes: {
                    class: 'rounded-2xl max-w-full h-auto border border-gray-100 my-4',
                },
            }),
            Placeholder.configure({
                placeholder,
            }),
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            Highlight.configure({
                multicolor: true,
            }),
            TextStyle,
            Color,
        ],
        content: content,
        onUpdate: ({ editor }) => {
            onChange(editor.getHTML());
        },
        editorProps: {
            attributes: {
                class: 'prose prose-sm sm:prose-base lg:prose-lg xl:prose-2xl prose-p:leading-snug prose-headings:leading-snug prose-li:leading-snug prose-p:my-1.5 leading-snug m-5 focus:outline-none min-h-[300px] max-w-none text-gray-800',
            },
        },
    });

    // Update content if it changes externally (e.g. during initial load or edit reset)
    useEffect(() => {
        if (editor && content !== editor.getHTML()) {
            editor.commands.setContent(content);
        }
    }, [content, editor]);

    if (!editor) {
        return null;
    }

    const addImage = () => {
        if (onImageUpload) {
            imageInputRef.current?.click();
            return;
        }
        const url = window.prompt('이미지 URL을 입력하세요');
        if (url) {
            editor.chain().focus().setImage({ src: url }).run();
        }
    };

    const uploadImageFile = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || !onImageUpload || uploadingImage) return;
        setUploadingImage(true);
        try {
            const url = await onImageUpload(file);
            if (!url) throw new Error('업로드된 이미지 주소를 받지 못했습니다.');
            editor.chain().focus().setImage({ src: url }).run();
        } catch (error) {
            console.error('Failed to upload editor image:', error);
            alert(`본문 이미지를 업로드하지 못했습니다.\n${error?.message || '잠시 후 다시 시도해 주세요.'}`);
        } finally {
            setUploadingImage(false);
        }
    };

    const setLink = () => {
        const previousUrl = editor.getAttributes('link').href;
        const url = window.prompt('URL을 입력하세요', previousUrl);

        if (url === null) {
            return;
        }

        if (url === '') {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            return;
        }

        editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    };

    return (
        <div className="w-full border border-gray-100 rounded-2xl overflow-hidden bg-white shadow-sm ring-1 ring-gray-950/5">
            {onImageUpload && <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={uploadImageFile} />}
            {/* Main Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 p-2 border-b border-gray-50 bg-gray-50/50 sticky top-0 z-10 backdrop-blur-sm">
                <div className="flex items-center gap-1 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <MenuButton onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo() || isCodeView} title="되돌리기"><Undo size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo() || isCodeView} title="다시 실행"><Redo size={18} /></MenuButton>
                </div>

                <div className="flex items-center gap-1 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <MenuButton preserveSelection onClick={() => applyEditorHeading(editor, 1)} isActive={editor.isActive('heading', { level: 1 }) || editor.isActive('inlineHeading', { level: 1 })} disabled={isCodeView} title="대제목"><Heading1 size={18} /></MenuButton>
                    <MenuButton preserveSelection onClick={() => applyEditorHeading(editor, 2)} isActive={editor.isActive('heading', { level: 2 }) || editor.isActive('inlineHeading', { level: 2 })} disabled={isCodeView} title="소제목"><Heading2 size={18} /></MenuButton>
                </div>

                <div className="flex items-center gap-1 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <MenuButton preserveSelection onClick={() => toggleEditorBold(editor)} isActive={isEditorBold(editor)} disabled={isCodeView} title="굵게"><Bold size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive('italic')} disabled={isCodeView} title="기울임"><Italic size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().toggleUnderline().run()} isActive={editor.isActive('underline')} disabled={isCodeView} title="밑줄"><UnderlineIcon size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().toggleHighlight().run()} isActive={editor.isActive('highlight')} disabled={isCodeView} title="형광펜"><Highlighter size={18} /></MenuButton>
                </div>

                {/* Color Selector */}
                <div className="flex items-center gap-1.5 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <span className="text-[11px] text-gray-400 font-black px-1 select-none">글자색</span>
                    <div className="flex items-center gap-1">
                        {/* Default Color */}
                        <button
                            type="button"
                            onClick={handleClearColor}
                            title="기본색"
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all bg-[#191f28] ${
                                !editor.getAttributes('textStyle').color ? 'scale-125 border-blue-600 ring-2 ring-blue-100' : 'border-gray-200 hover:scale-110'
                            }`}
                        >
                            {!editor.getAttributes('textStyle').color && <span className="text-[8px] text-white font-black">✓</span>}
                        </button>

                        {/* Recent Colors */}
                        {recentColors.map((color) => {
                            const active = editor.isActive('textStyle', { color });
                            return (
                                <button
                                    key={color}
                                    type="button"
                                    onClick={() => handleColorChange(color)}
                                    title={color}
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                                        active ? 'scale-125 border-blue-600 ring-2 ring-blue-100' : 'border-gray-200 hover:scale-110'
                                    }`}
                                    style={{ backgroundColor: color }}
                                >
                                    {active && <span className="text-[8px] text-white font-black">✓</span>}
                                </button>
                            );
                        })}

                        {/* Custom Color Selector (Color Picker) */}
                        <label className="relative w-4 h-4 rounded-full border border-gray-200 flex items-center justify-center cursor-pointer bg-gradient-to-tr from-[#ff4d4d] via-[#4dff4d] to-[#4d4dff] hover:scale-125 transition-all" title="직접 선택">
                            <input
                                type="color"
                                value={editor.getAttributes('textStyle').color || '#191f28'}
                                onChange={(e) => handleColorChange(e.target.value)}
                                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                            />
                            <Pipette size={9} className="text-white drop-shadow-sm pointer-events-none" />
                        </label>
                    </div>
                </div>

                <div className="flex items-center gap-1 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <MenuButton onClick={() => editor.chain().focus().setTextAlign('left').run()} isActive={editor.isActive({ textAlign: 'left' })} disabled={isCodeView} title="왼쪽 정렬"><AlignLeft size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().setTextAlign('center').run()} isActive={editor.isActive({ textAlign: 'center' })} disabled={isCodeView} title="가운데 정렬"><AlignCenter size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().setTextAlign('right').run()} isActive={editor.isActive({ textAlign: 'right' })} disabled={isCodeView} title="오른쪽 정렬"><AlignRight size={18} /></MenuButton>
                </div>

                <div className="flex items-center gap-1 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <select
                        onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'default') {
                                editor.chain().focus().unsetLineHeight().run();
                            } else {
                                editor.chain().focus().setLineHeight(val).run();
                            }
                        }}
                        disabled={isCodeView}
                        className="bg-transparent text-xs font-bold text-gray-500 hover:text-gray-900 border border-gray-200 rounded-lg p-1.5 outline-none cursor-pointer"
                        title="행간 조절"
                        value={editor.getAttributes('paragraph').lineHeight || editor.getAttributes('heading').lineHeight || 'default'}
                    >
                        <option value="default">행간 (기본)</option>
                        <option value="1.2">1.2 (좁게)</option>
                        <option value="1.5">1.5 (보통)</option>
                        <option value="1.8">1.8 (넓게)</option>
                        <option value="2.0">2.0 (아주 넓게)</option>
                        <option value="2.4">2.4 (최대)</option>
                    </select>
                </div>

                <div className="flex items-center gap-1 border-r border-gray-200 pr-1 mr-1 shrink-0">
                    <MenuButton onClick={() => editor.chain().focus().toggleBulletList().run()} isActive={editor.isActive('bulletList')} disabled={isCodeView} title="글머리 기호"><List size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().toggleOrderedList().run()} isActive={editor.isActive('orderedList')} disabled={isCodeView} title="번호 매기기"><ListOrdered size={18} /></MenuButton>
                    <MenuButton onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive('blockquote')} disabled={isCodeView} title="인용구"><Quote size={18} /></MenuButton>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    <MenuButton onClick={setLink} isActive={editor.isActive('link')} disabled={isCodeView} title="링크"><LinkIcon size={18} /></MenuButton>
                    <MenuButton onClick={addImage} disabled={isCodeView || uploadingImage} title={uploadingImage ? '이미지 업로드 중' : '이미지 업로드'}><ImageIcon size={18} /></MenuButton>
                </div>

                <div className="ml-auto shrink-0 pl-1">
                    <MenuButton
                        onClick={() => setIsCodeView(!isCodeView)}
                        isActive={isCodeView}
                        title={isCodeView ? "에디터 보기" : "코드 보기"}
                    >
                        <Code size={18} />
                    </MenuButton>
                </div>
            </div>

            {/* Bubble Menu for quick access */}
            {
                editor && (
                    <BubbleMenu editor={editor} tippyOptions={{ duration: 100 }} className="flex items-center bg-gray-900 text-white rounded-lg shadow-xl overflow-hidden px-1 py-1">
                        <button
                            type="button"
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => toggleEditorBold(editor)}
                            aria-label="굵게"
                            aria-pressed={isEditorBold(editor)}
                            className={`p-1.5 rounded hover:bg-gray-800 transition ${isEditorBold(editor) ? 'text-blue-400' : 'text-white'}`}
                        >
                            <Bold size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => editor.chain().focus().toggleItalic().run()}
                            className={`p-1.5 rounded hover:bg-gray-800 transition ${editor.isActive('italic') ? 'text-blue-400' : 'text-white'}`}
                        >
                            <Italic size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => editor.chain().focus().toggleUnderline().run()}
                            className={`p-1.5 rounded hover:bg-gray-800 transition ${editor.isActive('underline') ? 'text-blue-400' : 'text-white'}`}
                        >
                            <UnderlineIcon size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => editor.chain().focus().toggleHighlight().run()}
                            className={`p-1.5 rounded hover:bg-gray-800 transition ${editor.isActive('highlight') ? 'text-yellow-400' : 'text-white'}`}
                        >
                            <Highlighter size={16} />
                        </button>
                        <div className="w-[1px] h-4 bg-gray-700 mx-1" />
                        <button
                            type="button"
                            onClick={setLink}
                            className={`p-1.5 rounded hover:bg-gray-800 transition ${editor.isActive('link') ? 'text-blue-400' : 'text-white'}`}
                        >
                            <LinkIcon size={16} />
                        </button>
                    </BubbleMenu>
                )
            }

            {isCodeView ? (
                <textarea
                    value={content}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full min-h-[400px] p-5 font-mono text-sm text-gray-800 bg-gray-50/50 focus:outline-none resize-y"
                    placeholder="HTML 코드를 입력하세요..."
                />
            ) : (
                <EditorContent editor={editor} />
            )}

            <style>{`
                .tiptap p.is-editor-empty:first-child::before {
                    color: #adb5bd;
                    content: attr(data-placeholder);
                    float: left;
                    height: 0;
                    pointer-events: none;
                }
                /* Higher specificity to override prose defaults if needed */
                .tiptap.prose {
                    max-width: none;
                }
                .tiptap.prose :first-child {
                    margin-top: 0;
                }
                .tiptap.prose :last-child {
                    margin-bottom: 0;
                }
                .tiptap {
                    font-family: inherit;
                }
            `}</style>
        </div >
    );
};

export default ModernEditor;
