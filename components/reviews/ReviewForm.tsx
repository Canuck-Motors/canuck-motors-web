"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PencilLine, Star } from "lucide-react";
import { submitReview } from "@/app/product/[slug]/review-actions";
import { useReviewBoard } from "@/components/reviews/ReviewsBoard";
import type { MyReview } from "@/lib/product-reviews";
import { cleanReview, TEXT_MAX, TITLE_MAX } from "@/lib/review-rules";

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
const field = "w-full rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-3 text-sm text-white placeholder:text-white/40 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/40";

// Only rendered for a customer who received this part from us. The server checks that again when it is posted.
export default function ReviewForm({ productId, name, mine }: { productId: number; name: string; mine: MyReview | null }) {
  const router = useRouter();
  const board = useReviewBoard();
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(mine?.rating ?? 0);
  const [over, setOver] = useState(0);
  const [title, setTitle] = useState(mine?.title ?? "");
  const [text, setText] = useState(mine?.text ?? "");
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "shown" | "hidden">("");
  const [busy, start] = useTransition();
  const first = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const { writing } = board;

  useEffect(() => {
    writing(open);
    if (!open) return;
    const timer = setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 520); // once it has unfolded
    return () => clearTimeout(timer);
  }, [open, writing]);

  const post = (e: React.FormEvent) => {
    e.preventDefault();
    const check = cleanReview({ rating: stars, title, text });
    if (!check.ok) return setError(check.error);
    setError("");
    start(async () => {
      try {
        const res = await submitReview({ productId, rating: stars, title, text });
        if (!res.ok) return setError(res.error);
        setDone(res.hidden ? "hidden" : "shown");
        setOpen(false);
        board.posted(res.key);
        router.refresh();
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  };

  if (done) {
    return (
      <div role="status" className="relative text-center">
        <div className="relative mx-auto h-16 w-16">
          {done === "shown" && Array.from({ length: 12 }, (_, i) => (
            <Star key={i} aria-hidden="true" className="cm-rv-burst absolute left-1/2 top-1/2 h-4 w-4 fill-current text-amber-400" style={{ "--a": `${i * 30}deg`, "--d": `${58 + (i % 3) * 16}px` } as CSSProperties} />
          ))}
          <span className="cm-rv-seal grid h-16 w-16 place-items-center rounded-full bg-green-600 text-white"><Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" /></span>
        </div>
        <p className="mt-3 text-lg font-black">Thank you, {name.split(" ")[0]}!</p>
        <p className="mt-1 text-sm text-white/70">{done === "shown" ? "Your review is live for other buyers." : "Your changes are saved. This review is not shown on the site right now."}</p>
        <button type="button" onClick={() => setDone("")} className="mt-3 text-sm font-bold text-white underline underline-offset-4 hover:text-amber-300">Change my review</button>
      </div>
    );
  }

  return (
    <div>
      {!open && (
        <>
          <button
            type="button"
            onClick={() => { setOpen(true); requestAnimationFrame(() => first.current?.focus({ preventScroll: true })); }}
            className="cm-rv-cta cm-button-primary relative w-full gap-2 overflow-hidden"
          >
            <PencilLine className="h-4 w-4" aria-hidden="true" /> {mine ? "Change my review" : "Write a review"}
          </button>
          <p className="mt-2.5 text-center text-xs text-white/60">
            {mine?.hidden ? "Your review is not shown on the site right now." : "You bought this part, so you can review it."}
          </p>
        </>
      )}

      <div className="cm-rv-fold" data-open={open} inert={!open}>
        <div className="min-h-0 overflow-hidden">
          <form ref={form} onSubmit={post} noValidate className="scroll-mb-28 scroll-mt-28 md:scroll-mb-6 px-0.5 pb-1">
            <fieldset>
              <legend className="w-full text-center text-sm font-black">How was this part?</legend>
              <div className="mt-2 flex justify-center gap-1" onMouseLeave={() => setOver(0)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} onMouseEnter={() => setOver(n)} className="group relative cursor-pointer p-1">
                    <input ref={n === 1 ? first : undefined} type="radio" name="stars" value={n} checked={stars === n} onChange={() => { setStars(n); setOver(0); setError(""); }} className="peer sr-only" />
                    <Star
                      key={stars === n ? "on" : "off"}
                      aria-hidden="true"
                      className={`h-9 w-9 rounded-md fill-current transition duration-150 group-hover:scale-110 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white ${n <= (over || stars) ? "text-amber-400" : "text-white/20"} ${n <= stars && !over ? "cm-rv-star" : ""}`}
                      style={{ "--i": n } as CSSProperties}
                    />
                    <span className="sr-only">{n} {n === 1 ? "star" : "stars"}: {WORDS[n]}</span>
                  </label>
                ))}
              </div>
              <p key={over || stars} aria-hidden="true" className="cm-rv-word h-6 text-center text-sm font-bold text-amber-300">{WORDS[over || stars]}</p>
            </fieldset>

            <label className="sr-only" htmlFor="review-title">Headline (optional)</label>
            <input id="review-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Headline (optional)" className={`${field} mt-2`} />
            <label className="sr-only" htmlFor="review-text">Your review</label>
            <textarea id="review-text" value={text} maxLength={TEXT_MAX} rows={5} onChange={(e) => { setText(e.target.value); setError(""); }} placeholder="Did it fit? How was the quality and the installation?" className={`${field} mt-3 resize-y`} />
            <p className="mt-1.5 flex justify-between gap-3 text-xs text-white/55">
              <span>Shown as <b className="text-white/80" data-no-translate>{name}</b></span>
              <span className="tabular-nums">{text.length}/{TEXT_MAX}</span>
            </p>
            {error && <p role="alert" className="mt-3 rounded-xl bg-red-500/20 px-3 py-2 text-sm font-semibold text-red-100">{error}</p>}
            <div className="mt-4 flex items-center gap-3">
              <button type="submit" disabled={busy} className="cm-button-primary grow gap-2 disabled:opacity-60">
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} {busy ? "Posting..." : mine ? "Save changes" : "Post review"}
              </button>
              <button type="button" onClick={() => { setOpen(false); setError(""); }} className="px-2 text-sm font-semibold text-white/70 hover:text-white">Cancel</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
