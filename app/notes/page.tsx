"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import NoteEditor from "@/components/NoteEditor";
import { Icon, Loading } from "@/components/ui";
import { usePlanner } from "@/lib/store";
import type { NotePage } from "@/lib/types";

/** Saving to an account stops at 900 KB for the whole planner: warn before that */
const NEARLY_FULL = 700_000;

const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const nameOf = (n: NotePage) => n.title.trim() || words(n.content).slice(0, 40) || "Untitled page";
const edited = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// the open page is in the address, so the phone's Back button returns to the list
const openPage = (id: string | null) => {
  window.history.pushState(null, "", id ? `/notes?page=${id}` : "/notes");
  window.scrollTo(0, 0);
};

export default function NotesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Notepad />
    </Suspense>
  );
}

function Notepad() {
  const { data, loaded, addNote, updateNote, deleteNote } = usePlanner();
  const asked = useSearchParams().get("page");
  const [search, setSearch] = useState("");
  if (!loaded) return <Loading />;

  const pages = data.notes;
  const chosen = pages.find((n) => n.id === asked);
  // computers always show a page beside the list; phones show the list until you tap one
  const page = chosen ?? pages[0];
  const index = page ? pages.indexOf(page) : -1;
  const find = search.trim().toLowerCase();
  const listed = pages.filter((n) => !find || `${n.title} ${words(n.content)}`.toLowerCase().includes(find));
  const size = pages.reduce((sum, n) => sum + n.content.length, 0);

  const newPage = () => {
    setSearch("");
    openPage(addNote());
  };

  return (
    <div>
      <div className={`mb-4 items-center justify-between gap-3 ${chosen ? "hidden lg:flex" : "flex"}`}>
        <div>
          <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">Notepad</p>
          <h1 className="text-xl font-extrabold text-black sm:text-2xl">My notes</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={newPage}>
          <Icon name="plus" /> New page
        </button>
      </div>

      {size > NEARLY_FULL && (
        <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          Your notepad is nearly full. Delete pages you no longer need, or your planner may stop saving to your account.
        </p>
      )}

      {!page ? (
        <button
          type="button"
          onClick={newPage}
          className="w-full rounded-2xl border-2 border-dashed border-sky-200 p-12 text-center text-sm text-black/60 hover:border-sky-400 hover:bg-sky-50"
        >
          <Icon name="note" className="mx-auto mb-3 h-8 w-8 text-sky-500" />
          <span className="block font-bold text-black">Your notepad is empty</span>
          Tap to write your first page: lists, ideas, tables, anything.
        </button>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className={`card p-3 lg:sticky lg:top-20 ${chosen ? "hidden lg:block" : ""}`}>
            <input
              type="search"
              className="input mb-2"
              placeholder="Search pages"
              aria-label="Search pages"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ol className="space-y-1 lg:max-h-[65vh] lg:overflow-y-auto">
              {listed.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openPage(n.id)}
                    aria-current={n === page ? "page" : undefined}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-sky-50 ${
                      n === page ? "lg:bg-sky-100" : ""
                    }`}
                  >
                    <span className="mt-0.5 min-w-5 text-right text-xs font-bold text-sky-600">{pages.indexOf(n) + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-black">{nameOf(n)}</span>
                      <span className="block truncate text-xs text-black/60">
                        {edited(n.updatedAt)}
                        {n.title.trim() && n.content && ` · ${words(n.content).slice(0, 60)}`}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {listed.length === 0 && <p className="px-2 py-4 text-center text-sm text-black/60">No page has those words.</p>}
          </aside>

          <section className={`card min-w-0 ${chosen ? "" : "hidden lg:block"}`} aria-label={nameOf(page)}>
            <div className="flex items-center justify-between gap-2 px-2 pt-2 sm:px-4">
              <button type="button" className="btn btn-ghost px-2.5 text-xs lg:hidden" onClick={() => openPage(null)}>
                <Icon name="left" /> All pages
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="btn btn-ghost px-2"
                  aria-label="Previous page"
                  disabled={index === 0}
                  onClick={() => openPage(pages[index - 1].id)}
                >
                  <Icon name="left" />
                </button>
                <span className="text-xs whitespace-nowrap text-black/60">
                  Page {index + 1} of {pages.length}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost px-2"
                  aria-label="Next page"
                  disabled={index === pages.length - 1}
                  onClick={() => openPage(pages[index + 1].id)}
                >
                  <Icon name="right" />
                </button>
              </div>
              <div className="flex items-center">
                <button type="button" className="btn btn-ghost px-2 lg:hidden" aria-label="New page" onClick={newPage}>
                  <Icon name="plus" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost px-2 text-red-600"
                  aria-label="Delete this page"
                  title="Delete this page"
                  onClick={() => {
                    if (!confirm(`Delete "${nameOf(page)}"? This can't be undone.`)) return;
                    const next = pages[index + 1] ?? pages[index - 1];
                    deleteNote(page.id);
                    openPage(next?.id ?? null);
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            </div>
            <input
              className="w-full bg-transparent px-4 pt-2 pb-3 text-2xl font-extrabold text-black outline-none placeholder:text-black/35 sm:px-8"
              placeholder="Page title"
              aria-label="Page title"
              maxLength={200}
              value={page.title}
              onChange={(e) => updateNote(page.id, { title: e.target.value })}
            />
            <NoteEditor key={page.id} content={page.content} onChange={(content) => updateNote(page.id, { content })} />
          </section>
        </div>
      )}
    </div>
  );
}
