"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function WarrantyFilters({
  order,
  status,
  options,
}: {
  order: string;
  status: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [text, setText] = useState(order);
  const [pending, start] = useTransition();
  const first = useRef(true);
  const go = (o: string, s: string) =>
    start(() =>
      router.replace(
        "/admin/warranties" +
          (o.trim() || s
            ? "?" +
              new URLSearchParams({
                ...(o.trim() ? { order: o.trim() } : {}),
                ...(s ? { status: s } : {}),
              })
            : ""),
        { scroll: false },
      ),
    );
  // Search as you type.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => go(text, status), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className="my-6 space-y-3" aria-busy={pending}>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Search by order number"
        placeholder="Search order number, e.g. 85EAEDEC7BF5"
        className="w-full max-w-md rounded-xl border bg-white px-4 py-2.5 text-sm"
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => go(text, o.value)}
            aria-pressed={status === o.value}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ring-1 transition ${
              status === o.value
                ? "bg-ink text-white ring-ink"
                : "bg-white text-ink ring-black/10 hover:bg-zinc-50"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
