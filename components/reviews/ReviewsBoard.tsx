"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, BadgeCheck, MessageSquareText } from "lucide-react";
import StarRating from "@/components/StarRating";
import { summarize, type ReviewView } from "@/lib/review-rules";

const FIRST = 4; // keeps the tab short

const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });

type Board = { writing: (on: boolean) => void; posted: (key: string) => void };
const BoardContext = createContext<Board>({ writing: () => undefined, posted: () => undefined });
export const useReviewBoard = () => useContext(BoardContext);

// The reviews of one part. `children` is the place where a buyer gets the form (or why there is none).
export default function ReviewsBoard({ sku, reviews, children }: { sku: string | null; reviews: ReviewView[]; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // still = as the server sent it, wait = below the screen and set to zero, go = play
  const [stage, setStage] = useState<"still" | "wait" | "go">("still");
  const [fresh, setFresh] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [all, setAll] = useState(false);
  const { average, count, counts } = useMemo(() => summarize(reviews), [reviews]);

  useEffect(() => {
    const el = panel.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    if (box.height > 0 && box.top < innerHeight * 0.85) return; // already on screen. Height 0 = the tab is still closed
    const io = new IntersectionObserver(
      ([entry]) => {
        setStage(entry.isIntersecting ? "go" : "wait");
        if (entry.isIntersecting) io.disconnect();
      },
      { rootMargin: "0px 0px -18% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Bring a review that was just posted into view once it is in the list
  const landed = fresh && reviews.some((r) => r.key === fresh) ? fresh : null;
  useEffect(() => {
    if (!landed) return;
    const timer = setTimeout(() => list.current?.querySelector(`[data-review="${landed}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 900);
    return () => clearTimeout(timer);
  }, [landed]);

  const posted = useCallback((key: string) => setFresh(key), []);
  const board = useMemo(() => ({ writing: setWriting, posted }), [posted]);
  const ordered = fresh ? [...reviews.filter((r) => r.key === fresh), ...reviews.filter((r) => r.key !== fresh)] : reviews;
  const shown = all ? ordered : ordered.slice(0, FIRST);
  const amazon = reviews.filter((r) => r.source === "amazon").length;

  return (
    <BoardContext.Provider value={board}>
      <section className="cm-rv" data-stage={stage} aria-labelledby="product-reviews-heading">
        <h2 id="product-reviews-heading" className="text-xl font-bold text-ink">
          {sku ? <>What buyers say about {sku}</> : "What buyers say about this part"}
        </h2>

        <div className="mt-4 grid items-start gap-6 lg:grid-cols-[22rem_1fr]">
          <div ref={panel} className="cm-rv-panel relative overflow-hidden rounded-[28px] bg-[#111113] p-6 text-white shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
            <span className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand/35 blur-3xl" aria-hidden="true" />
            <div className="relative">
              <div className="flex items-center gap-4">
                {count > 0 && <p className="text-5xl font-black tabular-nums tracking-[-0.04em]">{average.toFixed(1)}</p>}
                <div>
                {count > 0 && <StarRating rating={average} className="h-5 w-5" dark />}
                  <p className={count ? "mt-1 text-sm font-semibold text-white/70" : "text-lg font-black"}>
                    {count ? `${count} ${count === 1 ? "review" : "reviews"}` : "No reviews yet"}
                  </p>
                </div>
              </div>
              {count > 0 && (
                // Folded away while someone writes, so the form is in view
                <div className="cm-rv-fold" data-open={!writing}>
                <ul className="min-h-0 space-y-2 overflow-hidden pt-5">
                  {counts.map(({ stars, count: n }, i) => (
                    <li key={stars} className="grid grid-cols-[2.6rem_1fr_1.5rem] items-center gap-2 text-xs font-bold text-white/70">
                      <span>{stars} ★</span>
                      <span className="h-2 overflow-hidden rounded-full bg-white/10">
                        <span className="cm-rv-bar block h-full rounded-full bg-gradient-to-r from-brand to-amber-400" style={{ width: `${(n / count) * 100}%`, "--i": i } as CSSProperties} />
                      </span>
                      <span className="text-right tabular-nums">{n}</span>
                    </li>
                  ))}
                </ul>
                </div>
              )}
              <div className="mt-6 border-t border-white/10 pt-5">{children}</div>
            </div>
          </div>

          <div ref={list} className={count ? "" : "h-full"}>
            {count === 0 ? (
              <div className="grid h-full place-items-center rounded-[28px] border border-dashed border-black/15 bg-secondary/40 px-8 py-6 text-center">
                <div>
                  <MessageSquareText className="cm-rv-float mx-auto h-10 w-10 text-brand" aria-hidden="true" />
                  <p className="mt-4 text-lg font-black text-ink">No reviews for this part yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">Reviews from customers who bought it will show here.</p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {shown.map((r, i) => (
                  <article
                    key={r.key}
                    data-review={r.key}
                    data-fresh={r.key === fresh || undefined}
                    className="cm-rv-card relative flex flex-col rounded-[22px] border border-black/5 bg-white p-6 shadow-[0_12px_36px_rgba(0,0,0,0.05)]"
                    style={{ "--i": i % FIRST } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <StarRating rating={r.rating} />
                      <span className="text-xs font-semibold text-muted-foreground">{fmtDate(r.date)}</span>
                    </div>
                    {/* The customer's own words are never translated */}
                    <div data-no-translate className="grow">
                      {r.title && <p className="mt-3 break-words font-black text-ink">{r.title}</p>}
                      <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-6 text-muted-foreground">“{r.text}”</p>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-ink/70">
                        <span data-no-translate>{r.name}</span> ·
                        <span className="cm-rv-stamp inline-flex items-center gap-1">
                          {r.source === "site" && <BadgeCheck className="h-4 w-4 text-green-700" aria-hidden="true" />}
                          {r.badge}
                        </span>
                      </span>
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-brand hover:underline">
                          View on Amazon <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="font-semibold text-muted-foreground">Bought on canuckmotors.ca</span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {ordered.length > FIRST && !all && (
              <button type="button" onClick={() => setAll(true)} className="mt-5 rounded-full border border-brand/30 px-6 py-2.5 text-sm font-bold text-brand transition hover:bg-brand hover:text-white">
                Show all {ordered.length} reviews
              </button>
            )}
            {amazon > 0 && <p className="mt-4 text-xs text-muted-foreground">{amazon === count ? "These reviews are from Amazon.ca." : `${amazon} of these reviews are from Amazon.ca.`}</p>}
          </div>
        </div>
      </section>
    </BoardContext.Provider>
  );
}
