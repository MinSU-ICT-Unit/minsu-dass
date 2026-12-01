import { useId, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import DOMPurify from 'dompurify'

const tags = ['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a', 'hr']
const sanitize = (html: string) => DOMPurify.sanitize(html, {
  ALLOWED_TAGS: tags,
  ALLOWED_ATTR: ['href', 'start'],
  ALLOWED_URI_REGEXP: /^(https?:\/\/|mailto:)/i,
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
})

const extensions = [StarterKit.configure({
  heading: { levels: [2, 3, 4] },
  code: false,
  codeBlock: false,
  link: { openOnClick: false, defaultProtocol: 'https' },
})]

export function RichText({ html }: { html: string }) {
  return <div className="assessment-rich-text text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: sanitize(html) }}/>
}

export function RichTextEditor({ label, initial, onChange }: { label: string; initial: string; onChange: (html: string) => void }) {
  const labelId = useId()
  const [link, setLink] = useState<string | null>(null)
  const [linkError, setLinkError] = useState('')
  const editor = useEditor({
    extensions,
    content: sanitize(initial),
    editorProps: { attributes: { class: 'assessment-rich-text min-h-36 p-3 outline-none', role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': labelId } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : sanitize(editor.getHTML())),
  })
  const state = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive('bold'), italic: editor?.isActive('italic'), underline: editor?.isActive('underline'),
    heading: editor?.isActive('heading', { level: 2 }), subheading: editor?.isActive('heading', { level: 3 }),
    bullets: editor?.isActive('bulletList'), numbered: editor?.isActive('orderedList'),
    quote: editor?.isActive('blockquote'), link: editor?.isActive('link'),
    undo: editor?.can().undo(), redo: editor?.can().redo(),
  }) })
  if (!editor) return null
  const formatting = [
    ['Bold', state?.bold, () => editor.chain().focus().toggleBold().run()],
    ['Italic', state?.italic, () => editor.chain().focus().toggleItalic().run()],
    ['Underline', state?.underline, () => editor.chain().focus().toggleUnderline().run()],
    ['Heading', state?.heading, () => editor.chain().focus().toggleHeading({ level: 2 }).run()],
    ['Subheading', state?.subheading, () => editor.chain().focus().toggleHeading({ level: 3 }).run()],
    ['Bulleted list', state?.bullets, () => editor.chain().focus().toggleBulletList().run()],
    ['Numbered list', state?.numbered, () => editor.chain().focus().toggleOrderedList().run()],
    ['Quote', state?.quote, () => editor.chain().focus().toggleBlockquote().run()],
  ] as const
  return <div className="space-y-2">
    <div id={labelId} className="font-semibold">{label}</div>
    <div className="overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-brand">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50 p-2" role="group" aria-label={label + ' formatting'}>
        {formatting.map(([name, pressed, command]) => <button className={pressed ? 'primary-button' : 'outline-button'} type="button" key={name}
          aria-pressed={Boolean(pressed)} onMouseDown={e => e.preventDefault()} onClick={command}>{name}</button>)}
        <button type="button" className={state?.link ? 'primary-button' : 'outline-button'} onMouseDown={e => e.preventDefault()}
          onClick={() => { setLink(editor.getAttributes('link').href ?? ''); setLinkError('') }}>Link</button>
        <button type="button" className="outline-button" disabled={!state?.undo} onClick={() => editor.chain().focus().undo().run()}>Undo</button>
        <button type="button" className="outline-button" disabled={!state?.redo} onClick={() => editor.chain().focus().redo().run()}>Redo</button>
      </div>
      {link !== null && <div className="space-y-2 border-b border-slate-200 p-3">
        <label className="form-field"><span>Link URL</span>
          <input type="text" inputMode="url" placeholder="https://example.com" value={link} onChange={e => setLink(e.target.value)}/>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="primary-button" onClick={() => {
            let address: URL
            try {
              address = new URL(link.trim())
              if (!['https:', 'http:', 'mailto:'].includes(address.protocol)) throw new Error()
            } catch { setLinkError('Enter a valid https://, http://, or mailto: address.'); return }
            if (editor.state.selection.empty && !editor.isActive('link')) {
              editor.chain().focus().insertContent({ type: 'text', text: address.href, marks: [{ type: 'link', attrs: { href: address.href } }] }).run()
            } else {
              editor.chain().focus().extendMarkRange('link').setLink({ href: address.href }).run()
            }
            setLink(null)
          }}>Apply link</button>
          <button type="button" className="outline-button" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLink(null) }}>Remove link</button>
          <button type="button" className="outline-button" onClick={() => setLink(null)}>Cancel</button>
        </div>
        {linkError && <p className="text-sm text-red-700" role="alert">{linkError}</p>}
      </div>}
      <EditorContent editor={editor}/>
    </div>
  </div>
}
