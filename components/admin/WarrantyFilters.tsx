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
    <div className="my-6 flex flex-wrap gap-3" aria-busy={pending}>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Search by order number"
        placeholder="Search order number, e.g. 85EAEDEC7BF5"
        className="min-w-0 flex-1 basis-64 rounded-xl border bg-white px-4 py-2.5 text-sm"
      />
      <select
        value={status}
        onChange={(e) => go(text, e.target.value)}
        aria-label="Status"
        className="w-full rounded-xl border bg-white px-4 py-2.5 text-sm font-semibold sm:w-60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
