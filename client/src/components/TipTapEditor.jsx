"use client"

import { useEditor, EditorContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Image from "@tiptap/extension-image"
import Link, { isAllowedUri } from "@tiptap/extension-link"
import TextAlign from "@tiptap/extension-text-align"
import Underline from "@tiptap/extension-underline"
import BulletList from "@tiptap/extension-bullet-list"
import OrderedList from "@tiptap/extension-ordered-list"
import ListItem from "@tiptap/extension-list-item"
import Heading from "@tiptap/extension-heading"
import Placeholder from "@tiptap/extension-placeholder"
import Table from "@tiptap/extension-table"
import TableRow from "@tiptap/extension-table-row"
import TableHeader from "@tiptap/extension-table-header"
import TableCell from "@tiptap/extension-table-cell"
import { useState, useEffect, useRef, useId } from "react"
import {
  Bold,
  Italic,
  UnderlineIcon,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ImageIcon,
  LinkIcon,
  Unlink,
  ChevronDown,
  Video as VideoIcon,
  Table as TableIcon,
  Rows3,
  Columns3,
  Trash2,
  Type,
  Youtube as YoutubeIcon,
} from "lucide-react"
import ImageUpload from "./ImageUpload"
import VideoUpload from "./VideoUpload"
import { Node } from "@tiptap/core"
import { getFullImageUrl } from "../utils/imageUtils"
import { parseYoutubeUrl, buildYoutubeEmbedUrl, getYoutubeThumbnailUrl } from "../utils/youtube"
import "./TipTapEditor.css"

// Image with its own textAlign attribute so the toolbar alignment buttons can
// target a selected image as well as text.
const CustomImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      textAlign: {
        default: null,
        parseHTML: (element) => element.style.textAlign || null,
        renderHTML: (attributes) =>
          attributes.textAlign ? { style: `text-align: ${attributes.textAlign}` } : {},
      },
    }
  },
})

// Custom Video Extension for TipTap
const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      src: {
        default: null,
      },
      controls: {
        default: true,
      },
      class: {
        default: "max-w-full h-auto rounded-lg my-4",
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: "video",
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ["video", HTMLAttributes]
  },

  addCommands() {
    return {
      setVideo:
        (options) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: options,
          })
        },
    }
  },
})

// YouTube embed. Saved as a wrapper div around an iframe so the public page can
// keep it responsive (see .tiptap-youtube in TipTapEditor.css). Only the video
// id and start time are kept as attributes; the iframe src is always rebuilt
// from them, so pasted HTML cannot smuggle in a frame from anywhere else.
const YoutubeEmbed = Node.create({
  name: "youtube",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      videoId: { default: null },
      start: { default: 0 },
    }
  },

  parseHTML() {
    const fromIframe = (iframe) => {
      const parsed = parseYoutubeUrl(iframe?.getAttribute("src") || "")
      return parsed ? { videoId: parsed.videoId, start: parsed.start } : false
    }

    return [
      {
        tag: "div[data-youtube-video]",
        getAttrs: (element) => fromIframe(element.querySelector("iframe")),
      },
      {
        // A bare YouTube iframe pasted in from the "Share > Embed" box.
        tag: "iframe[src]",
        getAttrs: (element) => fromIframe(element),
      },
    ]
  },

  renderHTML({ node }) {
    return [
      "div",
      { "data-youtube-video": "", class: "tiptap-youtube" },
      [
        "iframe",
        {
          src: buildYoutubeEmbedUrl(node.attrs.videoId, node.attrs.start),
          title: "YouTube video player",
          loading: "lazy",
          frameborder: "0",
          allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
          allowfullscreen: "true",
          referrerpolicy: "strict-origin-when-cross-origin",
        },
      ],
    ]
  },

  addCommands() {
    return {
      setYoutubeVideo:
        (options) =>
        ({ state, commands }) => {
          if (!options?.videoId) return false
          const node = {
            type: this.name,
            attrs: { videoId: options.videoId, start: options.start || 0 },
          }

          // With the cursor at the very start or end of a paragraph or heading,
          // a plain insert splits that block and leaves an empty one behind (an
          // empty heading even shows up in the post's table of contents). Put
          // the video beside the block instead.
          const { $from, empty } = state.selection
          const block = $from.parent
          if (empty && $from.depth === 1 && block.isTextblock && block.content.size > 0) {
            if ($from.parentOffset === 0) return commands.insertContentAt($from.before(), node)
            if ($from.parentOffset === block.content.size) return commands.insertContentAt($from.after(), node)
          }

          return commands.insertContent(node)
        },
    }
  },
})

const TipTapEditor = ({
  content = "",
  onChange,
  placeholder = "Enter description...",
  // Shows the "Insert YouTube Video" button. The node itself is always
  // registered, so an embed already in the content survives in every editor.
  enableYoutube = false,
  // CSS max-height for the writing area (e.g. "65vh"). When set, long content
  // scrolls inside the editor and the toolbar stays in view.
  maxHeight = "",
}) => {
  const [showImageUpload, setShowImageUpload] = useState(false)
  const [showVideoUpload, setShowVideoUpload] = useState(false)
  const [showLinkDialog, setShowLinkDialog] = useState(false)
  const [linkUrl, setLinkUrl] = useState("")
  const [linkText, setLinkText] = useState("")
  const [linkError, setLinkError] = useState("")
  const linkSelectionRef = useRef(null)
  const headingSelectionRef = useRef(null)
  const linkDialogId = useId()
  const [imageAlt, setImageAlt] = useState("")
  const [showAltDialog, setShowAltDialog] = useState(false)
  const [altDraft, setAltDraft] = useState("")
  const [showYoutubeDialog, setShowYoutubeDialog] = useState(false)
  const [youtubeUrl, setYoutubeUrl] = useState("")
  const [editorContent, setEditorContent] = useState(content)
  const editorRef = useRef(null)

  // Create editor instance
  const editor = useEditor({
    extensions: [
      // Disable list & heading from StarterKit so we can add configured versions below
      StarterKit.configure({
        bulletList: false,
        orderedList: false,
        listItem: false,
        heading: false,
      }),
      Underline,
      // list item must be registered before list containers
      ListItem,
      BulletList,
      OrderedList,
      // Add heading explicitly to ensure heading levels are available and work with TextAlign
      Heading.configure({
        levels: [1, 2, 3, 4, 5, 6],
      }),
      Placeholder.configure({
        placeholder: placeholder,
      }),
      CustomImage.configure({
        HTMLAttributes: {
          class: "max-w-full h-auto rounded-lg my-4",
        },
      }),
      Video,
      YoutubeEmbed,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "text-blue-600 underline hover:text-blue-800",
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph", "image"],
        alignments: ['left', 'center', 'right'],
        defaultAlignment: 'left',
      }),
      Table.configure({
        resizable: true,
        HTMLAttributes: {
          class: "tiptap-table",
        },
      }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: editorContent,
    onUpdate: ({ editor }) => {
      const html = editor.getHTML()
      setEditorContent(html)
      onChange(html)
    },
    editorProps: {
      attributes: {
        class: "focus:outline-none min-h-[200px] p-4",
      },
    },
  })

  editorRef.current = editor

  // Update editor content when content prop changes
  useEffect(() => {
    if (content !== editorContent) {
      setEditorContent(content)
      if (editorRef.current) {
        editorRef.current.commands.setContent(content)
      }
    }
  }, [content])

  if (!editor) {
    return null
  }

  const handleImageUpload = (imageUrl) => {
    const fullImageUrl = getFullImageUrl(imageUrl)
    const alt = imageAlt.trim()
    // alt is what screen readers announce and what search engines read, so it is
    // stored on the image node rather than being discarded.
    editor
      .chain()
      .focus()
      .setImage(alt ? { src: fullImageUrl, alt, title: alt } : { src: fullImageUrl })
      .run()
    setShowImageUpload(false)
    setImageAlt("")
  }

  // Alt text for an image that is already in the document.
  const openAltDialog = () => {
    setAltDraft(editor.getAttributes("image").alt || "")
    setShowAltDialog(true)
  }

  const applyAltText = () => {
    const alt = altDraft.trim()
    editor.chain().focus().updateAttributes("image", { alt, title: alt || null }).run()
    setShowAltDialog(false)
    setAltDraft("")
  }

  const isImageSelected = editor.isActive("image")
  const isInTable = editor.isActive("table")

  const handleVideoUpload = (videoUrl) => {
    const fullVideoUrl = getFullImageUrl(videoUrl)
    editor.chain().focus().setVideo({ src: fullVideoUrl, controls: true }).run()
    setShowVideoUpload(false)
  }

  const youtubePreview = parseYoutubeUrl(youtubeUrl)

  const closeYoutubeDialog = () => {
    setShowYoutubeDialog(false)
    setYoutubeUrl("")
  }

  const insertYoutubeVideo = () => {
    if (!youtubePreview) return
    editor.chain().focus().setYoutubeVideo(youtubePreview).run()
    closeYoutubeDialog()
  }

  const openLinkDialog = () => {
    const attributes = editor.getAttributes("link")
    const isEditing = editor.isActive("link")

    // Editing any part of a link applies to its full text, including formatted words.
    if (isEditing) editor.commands.extendMarkRange("link", attributes)
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, " ")
    linkSelectionRef.current = { from, to, text, attributes, isEditing }
    setLinkUrl(isEditing ? attributes.href || "" : "")
    setLinkText(text)
    setLinkError("")
    setShowLinkDialog(true)
  }

  const closeLinkDialog = () => {
    const selection = linkSelectionRef.current
    if (selection) editor.chain().setTextSelection(selection).focus().run()
    setShowLinkDialog(false)
    setLinkUrl("")
    setLinkText("")
    setLinkError("")
    linkSelectionRef.current = null
  }

  const removeLink = () => {
    const chain = editor.chain()
    if (showLinkDialog && linkSelectionRef.current) {
      chain.setTextSelection(linkSelectionRef.current)
    }
    chain.focus().extendMarkRange("link").unsetLink().run()
    if (showLinkDialog) closeLinkDialog()
  }

  const insertLink = () => {
    const href = linkUrl.trim()
    const selection = linkSelectionRef.current
    if (!href || !selection) {
      setLinkError("Enter a URL or an internal path such as /track-order.")
      return
    }
    if (!isAllowedUri(href)) {
      setLinkError("Enter a valid URL or internal page path.")
      return
    }

    const chain = editor.chain().setTextSelection(selection).focus()
    const text = linkText || selection.text || href
    const attributes = { ...selection.attributes, href }
    // Updating only the address keeps the existing bold, italic and other formatting.
    const applied = text === selection.text && selection.from !== selection.to
      ? chain.setLink(attributes).run()
      : chain.setLink(attributes).insertContent({
          type: "text",
          text,
          marks: [
            ...(editor.state.doc.resolve(selection.from).nodeAfter?.marks || [])
              .filter((mark) => mark.type.name !== "link")
              .map((mark) => mark.toJSON()),
            { type: "link", attrs: attributes },
          ],
        }).run()

    if (!applied) {
      setLinkError("Enter a valid URL or internal page path.")
      return
    }
    // Inserting text changes the selection positions. Keep the resulting cursor.
    linkSelectionRef.current = null
    closeLinkDialog()
  }

  const headingLevels = [
    { label: "Normal Text", level: 0 },
    { label: "Heading 1", level: 1 },
    { label: "Heading 2", level: 2 },
    { label: "Heading 3", level: 3 },
    { label: "Heading 4", level: 4 },
    { label: "Heading 5", level: 5 },
    { label: "Heading 6", level: 6 },
  ]

  const rememberHeadingSelection = () => {
    const { from, to } = editor.state.selection
    headingSelectionRef.current = { from, to }
  }

  const setHeading = (level) => {
    const chain = editor.chain()
    if (headingSelectionRef.current) chain.setTextSelection(headingSelectionRef.current)
    chain.focus()
    if (level === 0) {
      chain.setParagraph().run()
    } else {
      chain.setHeading({ level }).run()
    }
    headingSelectionRef.current = null
  }

  const getCurrentHeading = () => {
    for (let i = 1; i <= 6; i++) {
      if (editor.isActive("heading", { level: i })) {
        return headingLevels.find((h) => h.level === i)?.label || "Normal Text"
      }
    }
    return !editor.state.selection.empty && !editor.isActive("paragraph") ? "Mixed" : "Normal Text"
  }

  return (
    <div className="border border-gray-300 rounded-lg overflow-hidden bg-white">
      {/* Toolbar */}
      <div
        className="bg-gray-50 border-b border-gray-300 p-3 flex flex-wrap items-center gap-2"
        onMouseDown={(event) => {
          if (event.target.closest("button")) event.preventDefault()
        }}
      >
        {/* Heading Dropdown */}
        <div className="relative">
          <select
            aria-label="Text style"
            value={getCurrentHeading()}
            onPointerDown={rememberHeadingSelection}
            onFocus={rememberHeadingSelection}
            onChange={(e) => {
              const selectedHeading = headingLevels.find((h) => h.label === e.target.value)
              if (selectedHeading) {
                setHeading(selectedHeading.level)
              }
            }}
            className="appearance-none bg-white border border-gray-300 rounded px-3 py-1.5 pr-8 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {getCurrentHeading() === "Mixed" && <option value="Mixed" disabled>Mixed</option>}
            {headingLevels.map((heading) => (
              <option key={heading.level} value={heading.label}>
                {heading.label}
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
        </div>

        <div className="w-px h-6 bg-gray-300" />

        {/* Format Buttons */}
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive("bold") ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Bold"
        >
          <Bold size={16} />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive("italic") ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Italic"
        >
          <Italic size={16} />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive("underline") ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Underline"
        >
          <UnderlineIcon size={16} />
        </button>

        <div className="w-px h-6 bg-gray-300" />

        {/* List Buttons */}
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive("bulletList") ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Bullet List"
        >
          <List size={16} />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive("orderedList") ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Numbered List"
        >
          <ListOrdered size={16} />
        </button>

        <div className="w-px h-6 bg-gray-300" />

        {/* Alignment Buttons */}
        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive({ textAlign: "left" }) ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Align Left"
        >
          <AlignLeft size={16} />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive({ textAlign: "center" }) ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Align Center"
        >
          <AlignCenter size={16} />
        </button>

        <button
          type="button"
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive({ textAlign: "right" }) ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Align Right"
        >
          <AlignRight size={16} />
        </button>

        <div className="w-px h-6 bg-gray-300" />

        {/* Media Buttons */}
        <button
          type="button"
          onClick={() => setShowImageUpload(true)}
          className="p-2 rounded hover:bg-gray-200 transition-colors text-gray-700"
          title="Insert Image"
        >
          <ImageIcon size={16} />
        </button>

        <button
          type="button"
          onClick={() => setShowVideoUpload(true)}
          className="p-2 rounded hover:bg-gray-200 transition-colors text-gray-700"
          title="Insert Video"
        >
          <VideoIcon size={16} />
        </button>

        {enableYoutube && (
          <button
            type="button"
            onClick={() => setShowYoutubeDialog(true)}
            className={`p-2 rounded hover:bg-gray-200 transition-colors ${
              editor.isActive("youtube") ? "bg-gray-200 text-red-600" : "text-gray-700"
            }`}
            title="Insert YouTube Video"
            aria-label="Insert YouTube Video"
          >
            <YoutubeIcon size={16} />
          </button>
        )}

        <button
          type="button"
          onClick={openLinkDialog}
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            editor.isActive("link") ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title={editor.isActive("link") ? "Edit Link" : "Insert Link"}
          aria-label={editor.isActive("link") ? "Edit Link" : "Insert Link"}
          aria-pressed={editor.isActive("link")}
        >
          <LinkIcon size={16} />
        </button>

        {/* Insert a 3x3 table with a header row */}
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
          className={`p-2 rounded hover:bg-gray-200 transition-colors ${
            isInTable ? "bg-gray-200 text-blue-600" : "text-gray-700"
          }`}
          title="Insert Table"
        >
          <TableIcon size={16} />
        </button>

        {/* Alt text, shown only while an image is selected */}
        {isImageSelected && (
          <>
            <div className="w-px h-6 bg-gray-300" />
            <button
              type="button"
              onClick={openAltDialog}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors text-xs font-semibold"
              title="Add or edit the alt text of the selected image"
            >
              <Type size={14} />
              {editor.getAttributes("image").alt ? "Edit Alt Text" : "Add Alt Text"}
            </button>
          </>
        )}
      </div>

      {/* Table tools, shown only while the cursor is inside a table */}
      {isInTable && (
        <div className="bg-blue-50/60 border-b border-gray-300 px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-gray-600 flex items-center gap-1.5">
            <TableIcon size={14} /> Table
          </span>
          <div className="w-px h-5 bg-gray-300" />

          <span className="text-gray-500 flex items-center gap-1">
            <Columns3 size={13} /> Column
          </span>
          <button type="button" onClick={() => editor.chain().focus().addColumnBefore().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-gray-50 font-medium">+ Before</button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-gray-50 font-medium">+ After</button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-red-50 hover:text-red-600 font-medium">Delete</button>

          <div className="w-px h-5 bg-gray-300" />

          <span className="text-gray-500 flex items-center gap-1">
            <Rows3 size={13} /> Row
          </span>
          <button type="button" onClick={() => editor.chain().focus().addRowBefore().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-gray-50 font-medium">+ Above</button>
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-gray-50 font-medium">+ Below</button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-red-50 hover:text-red-600 font-medium">Delete</button>

          <div className="w-px h-5 bg-gray-300" />

          <button type="button" onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-gray-50 font-medium">Toggle Header</button>
          <button type="button" onClick={() => editor.chain().focus().mergeOrSplit().run()}
            className="px-2 py-1 rounded bg-white border border-gray-300 hover:bg-gray-50 font-medium">Merge / Split</button>

          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()}
            className="ml-auto flex items-center gap-1 px-2 py-1 rounded bg-white border border-red-200 text-red-600 hover:bg-red-50 font-medium">
            <Trash2 size={13} /> Delete Table
          </button>
        </div>
      )}

      {editor.isActive("link") && (
        <div
          className="flex flex-wrap items-center gap-2 border-b border-gray-300 bg-blue-50 px-3 py-2 text-sm"
          onMouseDown={(event) => {
            if (event.target.closest("button")) event.preventDefault()
          }}
        >
          <LinkIcon size={14} className="shrink-0 text-blue-600" />
          <span className="min-w-0 flex-1 break-all text-blue-800">
            {editor.getAttributes("link").href}
          </span>
          <button type="button" onClick={openLinkDialog}
            className="rounded border border-blue-200 bg-white px-2 py-1 font-medium text-blue-700 hover:bg-blue-100">
            Edit Link
          </button>
          <button type="button" onClick={removeLink}
            className="flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 font-medium text-gray-700 hover:bg-gray-100">
            <Unlink size={14} /> Remove Link
          </button>
        </div>
      )}

      {/* Editor Content */}
      <div className="min-h-[200px] overflow-y-auto" style={maxHeight ? { maxHeight } : undefined}>
        <EditorContent editor={editor} />
      </div>

      {/* Image Upload Modal */}
      {showImageUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Upload Image (WebP only)</h3>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Alt Text <span className="text-gray-400 font-normal">(describe the image)</span>
              </label>
              <input
                type="text"
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. Lenovo ThinkPad L15 open on a desk"
              />
              <p className="text-xs text-gray-400 mt-1">
                Read by screen readers and search engines. Set it before uploading; you can edit it later by
                selecting the image.
              </p>
            </div>

            <ImageUpload onImageUpload={handleImageUpload} isProduct={true} />
            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => {
                  setShowImageUpload(false)
                  setImageAlt("")
                }}
                className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Video Upload Modal */}
      {showVideoUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Upload Video</h3>
            <VideoUpload onVideoUpload={handleVideoUpload} />
            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowVideoUpload(false)}
                className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* YouTube Dialog */}
      {showYoutubeDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <YoutubeIcon size={20} className="text-red-600" />
              Insert YouTube Video
            </h3>

            <label className="block text-sm font-medium text-gray-700 mb-1">YouTube link</label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  insertYoutubeVideo()
                }
              }}
              autoFocus
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="https://www.youtube.com/watch?v=..."
            />
            {youtubeUrl.trim() && !youtubePreview ? (
              <p className="text-xs text-red-600 mt-1">
                That is not a YouTube video link. Paste the link from the address bar or the Share button.
              </p>
            ) : (
              <p className="text-xs text-gray-400 mt-1">
                Video, Shorts, live and youtu.be links all work. A start time in the link is kept.
              </p>
            )}

            {youtubePreview && (
              <div className="mt-4 relative rounded-lg overflow-hidden border border-gray-200 bg-black aspect-video">
                <img
                  src={getYoutubeThumbnailUrl(youtubePreview.videoId)}
                  alt="Video thumbnail"
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="rounded-xl bg-red-600 px-4 py-2 text-white shadow-lg">
                    <YoutubeIcon size={24} />
                  </span>
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={closeYoutubeDialog}
                className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={insertYoutubeVideo}
                disabled={!youtubePreview}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Insert Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Dialog */}
      {showLinkDialog && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault()
              event.stopPropagation()
              closeLinkDialog()
            } else if (event.key === "Enter" && event.target.tagName === "INPUT") {
              event.preventDefault()
              event.stopPropagation()
              insertLink()
            }
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby={`${linkDialogId}-title`}
            className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 id={`${linkDialogId}-title`} className="text-lg font-semibold mb-4">
              {linkSelectionRef.current?.isEditing ? "Edit Link" : "Insert Link"}
            </h3>
            <div className="space-y-4">
              <div>
                <label htmlFor={`${linkDialogId}-text`} className="block text-sm font-medium text-gray-700 mb-1">Link Text (Optional)</label>
                <input
                  id={`${linkDialogId}-text`}
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter link text"
                />
              </div>
              <div>
                <label htmlFor={`${linkDialogId}-url`} className="block text-sm font-medium text-gray-700 mb-1">URL</label>
                <input
                  id={`${linkDialogId}-url`}
                  type="text"
                  autoFocus
                  value={linkUrl}
                  onChange={(e) => {
                    setLinkUrl(e.target.value)
                    setLinkError("")
                  }}
                  aria-invalid={Boolean(linkError)}
                  aria-describedby={linkError ? `${linkDialogId}-error` : undefined}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="https://example.com or /track-order"
                />
              </div>
            </div>
            {linkError && <p id={`${linkDialogId}-error`} role="alert" className="mt-2 text-sm text-red-600">{linkError}</p>}
            <div className="flex justify-end gap-2 mt-6">
              {linkSelectionRef.current?.isEditing && (
                <button type="button" onClick={removeLink}
                  className="mr-auto px-3 py-2 text-red-600 rounded hover:bg-red-50">
                  Remove Link
                </button>
              )}
              <button
                type="button"
                onClick={closeLinkDialog}
                className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={insertLink}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                {linkSelectionRef.current?.isEditing ? "Save Link" : "Insert Link"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alt Text Dialog for an image already in the document */}
      {showAltDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Image Alt Text</h3>

            {editor.getAttributes("image").src && (
              <img
                src={editor.getAttributes("image").src}
                alt={altDraft || "Selected image"}
                className="w-full max-h-40 object-contain rounded border border-gray-200 bg-gray-50 mb-4"
              />
            )}

            <label className="block text-sm font-medium text-gray-700 mb-1">Alt Text</label>
            <input
              type="text"
              value={altDraft}
              onChange={(e) => setAltDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  applyAltText()
                }
              }}
              autoFocus
              className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Describe what the image shows"
            />
            <p className="text-xs text-gray-400 mt-1">
              Leave empty only for purely decorative images.
            </p>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => {
                  setShowAltDialog(false)
                  setAltDraft("")
                }}
                className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyAltText}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Save Alt Text
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TipTapEditor
