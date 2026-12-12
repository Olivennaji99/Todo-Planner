"use client";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Icon } from "./ui";

const SAVE_AFTER = 400;

const EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, defaultProtocol: "https" },
  }),
  TextStyle,
  Color,
  FontFamily,
  FontSize,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true } }),
  Placeholder.configure({ placeholder: "Start writing…" }),
  CharacterCount,
];

// mid tones, readable on both the light and the night page
const COLORS = [
  ["Red", "#e5484d"],
  ["Orange", "#e8710a"],
  ["Green", "#2b9a66"],
  ["Blue", "#2f7de1"],
  ["Purple", "#9a5cd0"],
  ["Pink", "#d6409f"],
  ["Grey", "#7c8a9c"],
];
const HIGHLIGHTS = [
  ["Yellow", "#fde68a"],
  ["Green", "#bbf7d0"],
  ["Blue", "#bae6fd"],
  ["Pink", "#fbcfe8"],
  ["Orange", "#fed7aa"],
];
const FONTS = [
  ["Georgia, 'Times New Roman', serif", "Serif"],
  ["ui-monospace, Consolas, monospace", "Typewriter"],
  ["'Comic Sans MS', 'Segoe Print', cursive", "Handwriting"],
];
const SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "30px", "36px"];

type Tray = "color" | "highlight" | "table" | "link" | null;

/** One notebook page with a Word-style toolbar. Saves by itself while you type. */
export default function NoteEditor({ content, onChange }: { content: string; onChange: (html: string) => void }) {
  const latest = useRef(content); // what's saved, as far as this editor knows
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const [save] = useState(() => () => {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    latest.current = pending.current;
    pending.current = null;
    onChangeRef.current(latest.current);
  });

  const editor = useEditor({
    extensions: EXTENSIONS,
    content,
    immediatelyRender: false, // the page is prepared on the server, where there's no editor
    editorProps: { attributes: { class: "notepad", "aria-label": "Page text", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => {
      pending.current = editor.isEmpty ? "" : editor.getHTML();
      clearTimeout(timer.current);
      timer.current = setTimeout(save, SAVE_AFTER);
    },
  });

  // Save at once when leaving the page or closing the app
  useEffect(() => {
    const leaving = () => document.visibilityState === "hidden" && flushSync(save);
    const closing = () => flushSync(save);
    document.addEventListener("visibilitychange", leaving);
    window.addEventListener("pagehide", closing);
    return () => {
      document.removeEventListener("visibilitychange", leaving);
      window.removeEventListener("pagehide", closing);
      save();
    };
  }, [save]);

  // The page was changed on another device
  useEffect(() => {
    if (!editor || pending.current !== null || content === latest.current) return;
    latest.current = content;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);

  if (!editor) return <div className="min-h-80" />;
  return (
    <>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} className="px-4 py-4 sm:px-8 sm:py-6" />
      <Words editor={editor} />
    </>
  );
}

function Words({ editor }: { editor: Editor }) {
  const words = useEditorState({ editor, selector: ({ editor }) => editor.storage.characterCount.words() as number });
  return (
    <p className="border-t border-sky-100 px-4 py-2 text-xs text-black/60 sm:px-8">
      {words} {words === 1 ? "word" : "words"} · saves by itself
    </p>
  );
}

function Tool({
  label,
  on = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      title={label}
      disabled={disabled}
      // keeps your selected words selected (and the phone keyboard open)
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-sm transition disabled:opacity-35 ${
        on ? "bg-sky-500 text-white" : "text-black hover:bg-sky-100"
      }`}
    >
      {children}
    </button>
  );
}

const Gap = () => <span className="mx-0.5 h-6 w-px shrink-0 bg-sky-200" aria-hidden="true" />;

function Toolbar({ editor }: { editor: Editor }) {
  const [tray, setTray] = useState<Tray>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      undo: e.can().undo(),
      redo: e.can().redo(),
      heading: ([1, 2, 3] as const).find((level) => e.isActive("heading", { level })) ?? 0,
      font: (e.getAttributes("textStyle").fontFamily as string) ?? "",
      size: (e.getAttributes("textStyle").fontSize as string) ?? "",
      color: (e.getAttributes("textStyle").color as string) ?? "",
      highlight: (e.getAttributes("highlight").color as string) ?? "",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
      justify: e.isActive({ textAlign: "justify" }),
      bullets: e.isActive("bulletList"),
      numbers: e.isActive("orderedList"),
      checks: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      link: e.isActive("link"),
      href: (e.getAttributes("link").href as string) ?? "",
      table: e.isActive("table"),
      canMerge: e.can().mergeCells(),
      canSplit: e.can().splitCell(),
    }),
  });
  const run = () => editor.chain().focus();
  const toggle = (t: Tray) => setTray(tray === t ? null : t);
  const left = !s.center && !s.right && !s.justify;
  const picker = "h-9 shrink-0 rounded-lg border border-sky-200 bg-surface px-1.5 text-sm text-black";

  return (
    <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 border-y border-sky-100 bg-surface sm:top-15">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="flex items-center gap-0.5 overflow-x-auto px-2 py-1.5 md:flex-wrap md:overflow-visible"
      >
        <Tool label="Undo" disabled={!s.undo} onClick={() => run().undo().run()}>
          <Icon name="undo" />
        </Tool>
        <Tool label="Redo" disabled={!s.redo} onClick={() => run().redo().run()}>
          <Icon name="redo" />
        </Tool>
        <Gap />
        <Tool label="Bold" on={s.bold} onClick={() => run().toggleBold().run()}>
          <b>B</b>
        </Tool>
        <Tool label="Italic" on={s.italic} onClick={() => run().toggleItalic().run()}>
          <i className="font-serif">I</i>
        </Tool>
        <Tool label="Underline" on={s.underline} onClick={() => run().toggleUnderline().run()}>
          <span className="underline">U</span>
        </Tool>
        <Tool label="Strikethrough" on={s.strike} onClick={() => run().toggleStrike().run()}>
          <span className="line-through">S</span>
        </Tool>
        <Tool label="Text colour" on={tray === "color"} onClick={() => toggle("color")}>
          <span className="border-b-4 leading-4 font-bold" style={{ borderColor: s.color || "currentColor" }}>
            A
          </span>
        </Tool>
        <Tool label="Highlight" on={tray === "highlight"} onClick={() => toggle("highlight")}>
          <span className="rounded px-1 font-bold text-[#111827]" style={{ background: s.highlight || "#fde68a" }}>
            ab
          </span>
        </Tool>
        <Gap />
        <select
          aria-label="Text style"
          className={picker}
          value={s.heading}
          onChange={(e) => {
            const level = Number(e.target.value) as 0 | 1 | 2 | 3;
            if (level) run().setHeading({ level }).run();
            else run().setParagraph().run();
          }}
        >
          <option value={0}>Normal text</option>
          <option value={1}>Title</option>
          <option value={2}>Heading</option>
          <option value={3}>Small heading</option>
        </select>
        <select
          aria-label="Font"
          className={picker}
          value={FONTS.some(([f]) => f === s.font) ? s.font : ""}
          onChange={(e) => (e.target.value ? run().setFontFamily(e.target.value).run() : run().unsetFontFamily().run())}
        >
          <option value="">Default font</option>
          {FONTS.map(([value, name]) => (
            <option key={name} value={value}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Text size"
          className={picker}
          value={SIZES.includes(s.size) ? s.size : ""}
          onChange={(e) => (e.target.value ? run().setFontSize(e.target.value).run() : run().unsetFontSize().run())}
        >
          <option value="">Size</option>
          {SIZES.map((x) => (
            <option key={x} value={x}>
              {parseInt(x)}
            </option>
          ))}
        </select>
        <Gap />
        <Tool label="Align left" on={left} onClick={() => run().setTextAlign("left").run()}>
          <Icon name="alignLeft" />
        </Tool>
        <Tool label="Align centre" on={s.center} onClick={() => run().setTextAlign("center").run()}>
          <Icon name="alignCenter" />
        </Tool>
        <Tool label="Align right" on={s.right} onClick={() => run().setTextAlign("right").run()}>
          <Icon name="alignRight" />
        </Tool>
        <Tool label="Justify" on={s.justify} onClick={() => run().setTextAlign("justify").run()}>
          <Icon name="alignJustify" />
        </Tool>
        <Gap />
        <Tool label="Bullet list" on={s.bullets} onClick={() => run().toggleBulletList().run()}>
          <Icon name="bullets" />
        </Tool>
        <Tool label="Numbered list" on={s.numbers} onClick={() => run().toggleOrderedList().run()}>
          <span className="text-xs font-bold">1. 2.</span>
        </Tool>
        <Tool label="Checklist" on={s.checks} onClick={() => run().toggleTaskList().run()}>
          <Icon name="checklist" />
        </Tool>
        <Tool label="Quote" on={s.quote} onClick={() => run().toggleBlockquote().run()}>
          <span className="font-serif text-xl leading-none font-bold">”</span>
        </Tool>
        <Gap />
        <Tool label="Add a table" on={tray === "table"} disabled={s.table} onClick={() => toggle("table")}>
          <Icon name="table" /> <span className="text-xs font-semibold">Table</span>
        </Tool>
        <Tool label="Link" on={tray === "link" || s.link} onClick={() => toggle("link")}>
          <Icon name="link" />
        </Tool>
        <Tool label="Dividing line" onClick={() => run().setHorizontalRule().run()}>
          <span className="block h-0.5 w-4 bg-current" />
        </Tool>
        <Tool label="Clear formatting" onClick={() => run().unsetAllMarks().clearNodes().run()}>
          <span className="text-xs font-semibold">Clear</span>
        </Tool>
      </div>

      {tray === "color" && (
        <Swatches
          colors={COLORS}
          none="Default colour"
          onPick={(c) => {
            if (c) run().setColor(c).run();
            else run().unsetColor().run();
            setTray(null);
          }}
        />
      )}
      {tray === "highlight" && (
        <Swatches
          colors={HIGHLIGHTS}
          none="No highlight"
          onPick={(c) => {
            if (c) run().setHighlight({ color: c }).run();
            else run().unsetHighlight().run();
            setTray(null);
          }}
        />
      )}
      {tray === "table" && !s.table && (
        <TableSize
          onPick={(rows, cols) => {
            run().insertTable({ rows, cols, withHeaderRow: true }).run();
            setTray(null);
          }}
        />
      )}
      {tray === "link" && (
        <LinkBox
          key={s.href}
          href={s.href}
          onSave={(href) => {
            // nothing selected and not on a link: add the address itself as the text
            if (editor.state.selection.empty && !s.link) {
              run().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
            } else run().extendMarkRange("link").setLink({ href }).run();
            setTray(null);
          }}
          onRemove={() => {
            run().extendMarkRange("link").unsetLink().run();
            setTray(null);
          }}
        />
      )}
      {s.table && (
        <div
          role="toolbar"
          aria-label="Table"
          className="flex items-center gap-0.5 overflow-x-auto border-t border-sky-100 bg-sky-50 px-2 py-1 text-xs font-semibold md:flex-wrap"
        >
          {(
            [
              ["Row above", () => run().addRowBefore().run()],
              ["Row below", () => run().addRowAfter().run()],
              ["Column left", () => run().addColumnBefore().run()],
              ["Column right", () => run().addColumnAfter().run()],
              ["Delete row", () => run().deleteRow().run()],
              ["Delete column", () => run().deleteColumn().run()],
              ["Header row", () => run().toggleHeaderRow().run()],
              ["Merge cells", () => run().mergeCells().run(), !s.canMerge],
              ["Split cell", () => run().splitCell().run(), !s.canSplit],
              ["Delete table", () => run().deleteTable().run()],
            ] as [string, () => void, boolean?][]
          ).map(([label, act, off]) => (
            <Tool key={label} label={label} disabled={off} onClick={act}>
              <span className="text-xs whitespace-nowrap">{label}</span>
            </Tool>
          ))}
        </div>
      )}
    </div>
  );
}

function Swatches({ colors, none, onPick }: { colors: string[][]; none: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-sky-100 bg-sky-50 px-3 py-2">
      {colors.map(([name, c]) => (
        <button
          key={c}
          type="button"
          aria-label={name}
          title={name}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(c)}
          className="h-8 w-8 rounded-full ring-1 ring-black/20 transition hover:scale-110"
          style={{ background: c }}
        />
      ))}
      <Tool label={none} onClick={() => onPick("")}>
        <span className="text-xs font-semibold">{none}</span>
      </Tool>
    </div>
  );
}

const ROWS = 6;
const COLS = 6;

/** Word-style grid: tap how big the table should be */
function TableSize({ onPick }: { onPick: (rows: number, cols: number) => void }) {
  const [size, setSize] = useState([3, 3]);
  return (
    <div className="border-t border-sky-100 bg-sky-50 px-3 py-2">
      <p className="mb-1.5 text-xs font-semibold text-black/70">
        Tap a size: {size[0]} {size[0] === 1 ? "row" : "rows"} × {size[1]} {size[1] === 1 ? "column" : "columns"}
      </p>
      <div className="inline-grid grid-cols-6 gap-1">
        {Array.from({ length: ROWS * COLS }, (_, i) => {
          const r = Math.floor(i / COLS) + 1;
          const c = (i % COLS) + 1;
          return (
            <button
              key={i}
              type="button"
              aria-label={`${r} by ${c} table`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setSize([r, c])}
              onFocus={() => setSize([r, c])}
              onClick={() => onPick(r, c)}
              className={`h-7 w-7 rounded border ${
                r <= size[0] && c <= size[1] ? "border-sky-500 bg-sky-200" : "border-sky-200 bg-surface"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

function LinkBox({ href, onSave, onRemove }: { href: string; onSave: (href: string) => void; onRemove: () => void }) {
  const [value, setValue] = useState(href);
  return (
    <form
      className="flex flex-wrap items-center gap-2 border-t border-sky-100 bg-sky-50 px-3 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        if (v) onSave(/^(https?:\/\/|mailto:|tel:)/i.test(v) ? v : `https://${v}`);
      }}
    >
      <input
        className="input min-w-40 flex-1"
        autoFocus
        aria-label="Web address"
        placeholder="Paste a web address"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button className="btn btn-primary px-3 py-2 text-xs">{href ? "Change link" : "Add link"}</button>
      {href && (
        <>
          <a className="btn btn-soft px-3 py-2 text-xs" href={href} target="_blank" rel="noopener noreferrer">
            Open
          </a>
          <button type="button" className="btn btn-ghost px-3 py-2 text-xs" onClick={onRemove}>
            Remove
          </button>
        </>
      )}
    </form>
  );
}
