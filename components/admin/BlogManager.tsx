"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { CheckCircle2, ChevronDown, Circle, Loader2, Sparkles, XCircle } from "lucide-react";
import {
  clearPhotos,
  deletePost,
  cancelBlogJob,
  getBlogJob,
  setPostStatus,
  startBlogJob,
  updatePostText,
} from "@/app/admin/blog/actions";

export type AdminPost = {
  id: number;
  slug: string;
  title: string;
  description: string;
  status: "draft" | "published" | "unpublished";
  mode: string;
  generatedBy: string;
  topic: string;
  createdAt: string;
  publishedAt: string;
  bodyHtml: string;
  photoCount: number;
  photos: { url: string; source: string; credit: string; creditUrl: string; pageUrl: string }[];
};

const STEPS = [
  { label: "AI researches your topic (news or how to find the right part)", note: "Researching and picking real facts" },
  { label: "AI tailors it to Canuck Motors", note: "Our real products and photos, links, quick answer and FAQ" },
  { label: "Humanizing the writing", note: "Natural voice, no robotic phrases" },
  { label: "Saving as a draft", note: "You review it, then publish" },
];

type StepState = "idle" | "running" | "done" | "error";

const badge: Record<AdminPost["status"], string> = {
  draft: "bg-amber-100 text-amber-800",
  published: "bg-emerald-100 text-emerald-800",
  unpublished: "bg-zinc-200 text-zinc-700",
};

const fmt = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" }) : "");

export default function BlogManager({ posts }: { posts: AdminPost[] }) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [steps, setSteps] = useState<StepState[]>(["idle", "idle", "idle", "idle"]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [previewId, setPreviewId] = useState<number | null>(null);
  const preview = posts.find((x) => x.id === previewId) ?? null;
  const setPreview = (p: AdminPost | null) => setPreviewId(p ? p.id : null);
  const [editing, setEditing] = useState<AdminPost | null>(null);
  const [msg, setMsg] = useState("");
  const [listOpen, setListOpen] = useState(false);

  // Generation runs on the server in the background. This page only starts it and then asks how it is going,
  // so switching tabs, locking the phone or taking a call does not stop it. A dropped check is just tried again.
  const JOB_KEY = "cm-blog-job";
  const topicRef = useRef<HTMLInputElement>(null);
  const runId = useRef(0); // bumped by Stop and by every new watch, so an old checker quietly ends

  const finish = useCallback(
    (job: { status: string; step: number; error?: string; result?: { id: number; products: number; photos: number; stock: number; photoNote: string } }) => {
      if (job.status === "running") {
        setSteps((prev) => prev.map((_, idx) => (idx < job.step ? "done" : idx === job.step ? "running" : "idle")));
        return false;
      }
      try {
        localStorage.removeItem(JOB_KEY);
      } catch {}
      setRunning(false);
      if (job.status === "cancelled") {
        setSteps(["idle", "idle", "idle", "idle"]);
        setMsg("Stopped. Fix the topic and press Generate again.");
      } else if (job.status === "done" && job.result) {
        const r = job.result;
        setSteps(["done", "done", "done", "done"]);
        setPreviewId(r.id);
        setMsg(`Draft saved with ${r.photos} product photo(s) and ${r.stock} stock photo(s). ${r.stock === 0 ? `No stock photos: ${r.photoNote} ` : ""}Check the preview, then publish from there when you're happy.`);
        setTopic("");
        router.refresh();
      } else {
        setSteps((prev) => prev.map((v) => (v === "running" ? "error" : v)));
        setError(job.error || "Something went wrong.");
      }
      return true;
    },
    [router],
  );

  const watch = useCallback(
    async (id: string) => {
      const mine = ++runId.current;
      setRunning(true);
      let misses = 0;
      try {
        while (runId.current === mine) {
          try {
            const r = await getBlogJob(id);
            if (runId.current !== mine) return; // stopped while waiting
            if (r.ok && r.data) {
              misses = 0;
              if (finish(r.data)) return;
            } else if (r.ok && !r.data) {
              if (++misses > 5) {
                finish({ status: "error", step: 0, error: "Could not find that generation. Please try again." });
                return;
              }
            }
          } catch {
            // Phone was asleep or offline: the server keeps working, so just ask again.
          }
          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, 3000);
            const wake = () => {
              if (document.visibilityState === "visible") {
                clearTimeout(t);
                document.removeEventListener("visibilitychange", wake);
                resolve();
              }
            };
            document.addEventListener("visibilitychange", wake);
            setTimeout(() => document.removeEventListener("visibilitychange", wake), 3100);
          });
        }
      } finally {
        // nothing to clean up
      }
    },
    [finish],
  );

  // Coming back to the page (or reopening it) picks up a generation that is still going.
  useEffect(() => {
    try {
      const id = localStorage.getItem(JOB_KEY);
      if (id) {
        setSteps(["running", "idle", "idle", "idle"]);
        void watch(id);
      }
    } catch {}
  }, [watch]);

  async function stop() {
    let id = "";
    try {
      id = localStorage.getItem(JOB_KEY) ?? "";
    } catch {}
    try {
      localStorage.removeItem(JOB_KEY);
    } catch {}
    if (id) void cancelBlogJob(id).catch(() => {});
    runId.current++;
    setRunning(false);
    setSteps(["idle", "idle", "idle", "idle"]);
    setError("");
    setMsg("Stopped. Fix the topic and press Generate again.");
  }

  // Stop, then jump into the topic box so the spelling can be fixed.
  async function editTopic() {
    await stop();
    setMsg("Stopped. Change the topic below, then press Generate new blog.");
    setTimeout(() => topicRef.current?.focus(), 50);
  }

  async function generate() {
    setRunning(true);
    setError("");
    setMsg("");
    setSteps(["running", "idle", "idle", "idle"]);
    try {
      const r = await startBlogJob(topic);
      if (!r.ok) throw new Error(r.error);
      try {
        localStorage.setItem(JOB_KEY, r.data.id);
      } catch {}
      void watch(r.data.id);
    } catch (e) {
      setSteps(["error", "idle", "idle", "idle"]);
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setRunning(false);
    }
  }

  function act(fn: () => Promise<unknown>, done: string) {
    setMsg("");
    start(async () => {
      try {
        await fn();
        setMsg(done);
        router.refresh();
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Something went wrong.");
      }
    });
  }

  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-[26px] border border-black/5 bg-white p-6 shadow-[0_12px_36px_rgba(0,0,0,0.06)]">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <label className="text-sm font-semibold text-ink">
            What should the blog be about?
            <input
              ref={topicRef}
              value={topic}
              disabled={running}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && topic.trim() && !running) {
                  e.preventDefault();
                  generate();
                }
              }}
              enterKeyHint="go"
              maxLength={200}
              placeholder="e.g. How to choose the right water pump for a Ford F-150, or new Canadian tariffs on auto parts"
              className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand/60 focus:ring-4 focus:ring-brand/10"
            />
          </label>
          {running ? (
            <div className="flex gap-2">
              <button type="button" onClick={editTopic} className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border-2 border-ink/20 px-5 py-3 text-sm font-bold text-ink transition hover:bg-ink/5">
                Edit topic
              </button>
              <button type="button" onClick={stop} className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border-2 border-red-600 px-5 py-3 text-sm font-bold text-red-700 transition hover:bg-red-50">
                <XCircle className="h-4 w-4" />
                Stop
              </button>
            </div>
          ) : (
            <button type="button" onClick={generate} disabled={!topic.trim()} className="cm-button-primary inline-flex items-center justify-center gap-2 disabled:opacity-60">
              <Sparkles className="h-4 w-4" />
              Generate new blog
            </button>
          )}
        </div>

        {steps.some((s) => s !== "idle") && (
          <ol className="mt-6 space-y-3">
            {STEPS.map((s, i) => (
              <li key={s.label} className="flex items-start gap-3">
                {steps[i] === "done" ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                ) : steps[i] === "running" ? (
                  <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-brand" />
                ) : steps[i] === "error" ? (
                  <XCircle className="mt-0.5 h-5 w-5 text-red-600" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 text-black/20" />
                )}
                <div>
                  <p className="text-sm font-bold text-ink">
                    {i + 1}. {s.label}
                  </p>
                  <p className="text-xs text-muted-foreground">{s.note}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        {running && <p className="mt-4 text-xs text-muted-foreground">This takes 1 to 3 minutes and keeps going in the background. You can switch tabs or lock your phone, and the draft will appear here.</p>}
        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </section>

      {msg && <p className="rounded-xl bg-ink/5 p-3 text-sm font-medium text-ink">{msg}</p>}

      <section className="space-y-4">
        <button
          type="button"
          onClick={() => setListOpen((o) => !o)}
          aria-expanded={listOpen}
          className="flex w-full items-center justify-between rounded-2xl border border-black/5 bg-white px-5 py-4 text-left shadow-[0_8px_24px_rgba(0,0,0,0.05)] transition hover:border-brand/30"
        >
          <span className="text-lg font-black text-ink">AI articles ({posts.length})</span>
          <ChevronDown className={`h-5 w-5 text-ink transition-transform duration-300 ${listOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {listOpen && posts.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet. Press Generate new blog.</p>}
        {listOpen && posts.map((p) => (
          <article key={p.id} className="rounded-[22px] border border-black/5 bg-white p-5 shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-2.5 py-1 font-bold capitalize ${badge[p.status]}`}>{p.status}</span>
              <span className="text-muted-foreground">
                {p.generatedBy === "auto" ? "Auto (15-day)" : "Manual"} · {p.mode === "news" ? "News" : "Guide"} · created {fmt(p.createdAt)}
                {p.publishedAt ? ` · published ${fmt(p.publishedAt)}` : ""}
              </span>
            </div>
            <h3 className="mt-2 text-base font-black text-ink">{p.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPreview(p)}
                className={p.status !== "published" ? "rounded-xl bg-brand px-3 py-1.5 text-sm font-bold text-white hover:opacity-90" : "rounded-xl border border-black/10 px-3 py-1.5 text-sm font-semibold hover:bg-black/5"}
              >
                {p.status !== "published" ? "Preview & publish" : "Preview"}
              </button>
              <button type="button" onClick={() => setEditing(p)} className="rounded-xl border border-black/10 px-3 py-1.5 text-sm font-semibold hover:bg-black/5">
                Edit title
              </button>
              {p.status !== "published" ? null : (
                <>
                  <a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer" className="rounded-xl border border-black/10 px-3 py-1.5 text-sm font-semibold hover:bg-black/5">
                    View live
                  </a>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => act(() => setPostStatus(p.id, "unpublished"), "Unpublished.")}
                    className="rounded-xl border border-black/10 px-3 py-1.5 text-sm font-semibold hover:bg-black/5 disabled:opacity-60"
                  >
                    Unpublish
                  </button>
                </>
              )}
              {p.photoCount > 0 && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(() => clearPhotos(p.id), "Stock photos removed from this article.")}
                  className="rounded-xl border border-black/10 px-3 py-1.5 text-sm font-semibold hover:bg-black/5 disabled:opacity-60"
                >
                  Remove stock photos ({p.photoCount})
                </button>
              )}
              {p.status !== "published" && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (confirm("Delete this article for good?")) act(() => deletePost(p.id), "Deleted.");
                  }}
                  className="rounded-xl px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                >
                  Delete
                </button>
              )}
            </div>
          </article>
        ))}
      </section>

      {preview && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[200] flex items-start justify-center overflow-y-auto bg-black/60 p-4" onClick={() => setPreview(null)}>
          <div className="my-8 w-full max-w-3xl rounded-[24px] bg-white p-6 md:p-10" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-col gap-2">
              <h2 className="text-2xl font-black tracking-[-0.03em] text-ink">{preview.title}</h2>
              <div className="sticky top-0 z-10 order-first -mx-2 flex justify-end gap-2 bg-white/95 px-2 py-2 backdrop-blur md:-mx-4">
                {preview.status !== "published" && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      const id = preview.id;
                      setPreview(null);
                      act(() => setPostStatus(id, "published"), "Published. It is live on /blog.");
                    }}
                    className="rounded-xl bg-brand px-3 py-1.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    Publish
                  </button>
                )}
                <button type="button" onClick={() => setPreview(null)} className="rounded-xl border border-black/10 px-3 py-1.5 text-sm font-semibold">
                  Close
                </button>
              </div>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{preview.description}</p>
            {(() => {
              const body = preview.bodyHtml;
              const h2s = [...body.matchAll(/<h2(?![^>]*id="faq")/gi)].map((m) => m.index ?? 0);
              const at = h2s.length >= 2 ? h2s[Math.floor(h2s.length / 2)] : -1;
              const first = at > 0 ? body.slice(0, at) : body;
              const second = at > 0 ? body.slice(at) : "";
              const cls = "mt-6 space-y-4 text-[15px] leading-7 text-muted-foreground [&_a]:font-semibold [&_a]:text-brand [&_blockquote]:rounded-2xl [&_blockquote]:border-l-4 [&_blockquote]:border-brand [&_blockquote]:bg-brand-tint/50 [&_blockquote]:p-4 [&_blockquote]:text-ink [&_figure]:my-6 [&_figure]:rounded-3xl [&_figure]:bg-ink [&_figure]:p-5 [&_figure_a]:text-white [&_img]:mx-auto [&_img]:h-48 [&_img]:w-48 [&_img]:rounded-full [&_img]:border-4 [&_img]:border-brand [&_img]:bg-zinc-100 [&_img]:object-contain [&_img]:p-2 [&_figcaption]:text-white/80 [&_figcaption]:text-center [&_figcaption]:mt-2 [&_figcaption]:text-sm [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-ink [&_h3]:mt-5 [&_h3]:font-black [&_h3]:text-ink [&_ol]:list-decimal [&_ol]:pl-6 [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6";
              const pic = (u?: string, r = "aspect-[16/9]") =>
                u ? (
                  <div className="mt-6 overflow-hidden rounded-2xl bg-ink">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" className={`${r} w-full object-cover`} />
                  </div>
                ) : null;
              return (
                <>
                  {pic(preview.photos[0]?.url, "aspect-[16/7]")}
                  <div className={cls} dangerouslySetInnerHTML={{ __html: first }} />
                  {pic(preview.photos[1]?.url)}
                  {second && <div className={cls} dangerouslySetInnerHTML={{ __html: second }} />}
                  {pic(preview.photos[2]?.url)}
                </>
              );
            })()}
          </div>
        </div>,
        document.body,
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setEditing(null)}>
          <form
            className="w-full max-w-lg space-y-4 rounded-[24px] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const id = editing.id;
              setEditing(null);
              act(() => updatePostText(id, String(f.get("title")), String(f.get("description"))), "Saved.");
            }}
          >
            <label className="block text-sm font-semibold text-ink">
              Title
              <input name="title" defaultValue={editing.title} maxLength={120} className="mt-1.5 w-full rounded-xl border border-black/10 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-sm font-semibold text-ink">
              Description (shown on Google and on the blog card)
              <textarea name="description" defaultValue={editing.description} rows={3} maxLength={300} className="mt-1.5 w-full rounded-xl border border-black/10 px-3 py-2.5 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-black/10 px-4 py-2 text-sm font-semibold">
                Cancel
              </button>
              <button type="submit" className="cm-button-primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
